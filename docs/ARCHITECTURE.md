# ARCHITECTURE: các quyết định lớn đã chốt

> File này chỉ chứa quyết định lớn **đã được người dùng chốt**. Chỉ sửa khi người dùng đồng ý
> (xem `.claude/rules/decisions-policy.md` mục 6).
>
> Nhãn trạng thái:
> - `ĐÃ CHỐT (ngày)`: không được tự đổi.
> - `HƯỚNG ĐÃ DUYỆT (ngày)`: người dùng đã chọn phương án, còn chờ duyệt thiết kế chi tiết.
> - `CHƯA CHỐT`: mới là hiện trạng đọc từ code.
>
> Chi tiết kỹ thuật nằm trong `docs/reference/`.

---

## 1. Stack
**Trạng thái:** ĐÃ CHỐT (2026-11-14)

| Lớp | Công nghệ |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript |
| UI | Tailwind CSS 4, shadcn/ui (base-ui), lucide-react, sonner (toast) |
| Form | react-hook-form + Zod |
| Lấy dữ liệu | Supabase JS gọi từ client, không dùng SWR/React Query |
| Backend | Supabase: Postgres + Auth + RLS + Edge Functions (Deno) |
| AI | Google Gemini 2.5 Flash qua REST, xoay vòng nhiều API key (`GEMINI_API_KEY` cách nhau dấu phẩy) |
| Hosting | Vercel (frontend + API routes), Supabase Cloud (DB + edge function) |
| Ngôn ngữ giao diện | Tiếng Anh (Q8 = A) |

## 2. Data model
**Trạng thái:** ĐÃ CHỐT (2026-11-15). Hướng: Q3 = A, Q4 = A, Q5 = A, Q11 = A. Thiết kế chi tiết 2.2 duyệt ở Q10, có một chỉnh sửa: **được trả dư**.
Chi tiết cột của hiện trạng: `docs/reference/database.md`

### 2.1 Hiện trạng
- `auth.users`, quan hệ 1 ─── n với các bảng dưới qua `user_id`.
- `wallets` (ví), `categories` (danh mục), `debt_partners` (đối tác nợ).
- `transactions`: **một bảng cho mọi biến động tiền**. Các cột liên kết: `wallet_id`, `to_wallet_id`, `category_id`,
  `debt_partner_id`, `repaid_by_transaction_id`. Ngoài ra có `wallet_balance_after`, `to_wallet_balance_after`, `source`.
- `chat_messages`, `raw_notifications`, `parser_templates`.
- Số dư ví do trigger cập nhật. Ngoại lệ: người dùng ghi đè số dư trực tiếp được.
  Với giao dịch trả nợ, trigger **đoán lại hướng tiền** mỗi lần chạy.

### 2.2 Thiết kế đích (đã chốt 2026-11-15)
Ba nguyên tắc:
- **(N1)** Mọi thay đổi số dư ví đều phải đi qua một dòng trong `transactions`, không có ngoại lệ.
- **(N2)** Ảnh hưởng của một giao dịch lên số dư chỉ phụ thuộc vào **chính dòng đó**: loại, số tiền, hướng.
  Trigger không tra cứu dòng khác để đoán.
- **(N3)** Các thao tác nhiều bước chạy **trong một hàm DB duy nhất** (atomic): hoặc thành công hết, hoặc không có gì thay đổi.

Thay đổi trên `transactions`:
| Thay đổi | Mục đích |
|---|---|
| Thêm loại `ADJUSTMENT` (điều chỉnh số dư) | Q3. Sửa số dư ví sẽ tạo một dòng `ADJUSTMENT` cho phần chênh lệch. Không tính vào báo cáo thu chi |
| Thêm cột `direction` ∈ {+1, −1}, **bắt buộc** với `DEBT_REPAYMENT` và `ADJUSTMENT`, để trống với loại khác | Q4 và N2. Hướng tiền được lưu cố định, không đoán lại. `amount` vẫn luôn dương |
| Thêm cột `repays_transaction_id` → transactions (giao dịch trả trỏ tới khoản nợ gốc) | Q4. Một khoản nợ có thể được trả **nhiều lần, từng phần** |
| Khoản nợ chuyển `COMPLETED` khi tổng các lần trả ≥ số nợ gốc, và quay lại `PENDING` khi tổng giảm xuống | Trigger tự tính lại sau mỗi lần thêm, sửa hoặc xóa giao dịch trả |
| Cột cũ `repaid_by_transaction_id` | Chuyển dữ liệu sang cột mới rồi ngừng dùng. Xóa cột ở một migration sau, khi đã chắc chắn |

Ràng buộc mới:
- **Không cho số dư ví thường âm (Q5)**: trigger báo lỗi `INSUFFICIENT_BALANCE` khi một giao dịch làm ví thường
  (`is_credit_card = false`) xuống dưới 0. Ngoại lệ: giao dịch có `source = 'notification'` vẫn được ghi (dùng cho
  đồng bộ ngân hàng sau này).
- **Được trả dư** (người dùng quyết ngày 2026-11-15, ví dụ trả thêm để cảm ơn). Một lần trả lớn hơn số còn nợ sẽ được chia
  lần lượt vào các khoản cũ nhất (Q11 = A). Phần dư sau khi đã trả hết mọi khoản thì gắn vào khoản cuối cùng: khoản đó hiện
  "trả dư X", còn nợ = 0. Ví vẫn đổi **đúng toàn bộ số tiền thực trả**. Phần dư **không** tạo khoản nợ ngược chiều.
- `amount > 0` với mọi loại giao dịch (hiện tại cho phép bằng 0).
- Client **không được ghi trực tiếp** cột `wallets.balance` (thu hồi quyền UPDATE trên cột này của role `authenticated`).
  Ví mới tạo có số dư 0, kèm một dòng `ADJUSTMENT` "Số dư ban đầu" nếu người dùng nhập số dư.

Hàm DB mới (gọi bằng `supabase.rpc`, chạy với quyền của người dùng nên RLS vẫn áp dụng):
| Hàm | Làm gì trong cùng một transaction |
|---|---|
| `save_transaction(payload)` | Tạo hoặc sửa giao dịch, tạo đối tác nợ mới nếu cần, gắn khoản trả vào nợ gốc |
| `delete_transaction(id)` | Xóa giao dịch, hoàn lại số dư, cập nhật trạng thái nợ gốc |
| `adjust_wallet_balance(wallet_id, new_balance, note, expected_balance)` | Tính chênh lệch so với số dư hiện tại và ghi một dòng `ADJUSTMENT`. Có `expected_balance` mà khác số dư thật thì từ chối (`BALANCE_CHANGED`, 2026-12-17) |
| `update_transaction_details(id, category_id, description, note)` | Chỉ đổi danh mục/mô tả/ghi chú, không đụng tiền (2026-12-17) |

Chuyển dữ liệu cũ (chạy trên production, **sẽ hỏi lại trước khi chạy**):
- Giao dịch trả nợ cũ: lấy `direction` từ loại của khoản nợ gốc đã liên kết. Khoản trả không liên kết được với nợ nào
  sẽ được **liệt kê ra cho anh xem trước**, không tự đoán.
- Tắt trigger trong lúc chuyển dữ liệu, để **số dư các ví không đổi một đồng nào**. Kiểm chứng bằng cách so tổng số dư
  từng ví trước và sau.
- Sao lưu (dump) dữ liệu trước khi chạy.

> **Cập nhật theo người dùng (Q18-Q20, 2026-11-15):** dữ liệu production hiện tại chỉ là dữ liệu test (5 tài khoản, nhiều dòng lỗi).
> Người dùng sẽ reset production và tạo tài khoản mới, nhưng **trước mắt để nguyên**. Vì vậy migration chỉ cần **chạy được không lỗi**
> trên dữ liệu cũ: khoản trả đã liên kết thì lấy `direction` từ nợ gốc, khoản trả mồ côi thì lấy theo đúng chiều mà trigger cũ
> đang áp (mặc định −1). **Bỏ** bước liệt kê khoản trả mồ côi. Vẫn giữ: sao lưu trước khi chạy, tắt trigger, số dư không đổi.

## 3. Đăng nhập / phân quyền
**Trạng thái:** ĐÃ CHỐT (2026-11-15). Hướng Q2 = A, thiết kế chi tiết 3.2 duyệt ở Q10.

### 3.1 Hiện trạng
- Supabase Auth, email + mật khẩu.
- `src/proxy.ts` chỉ kiểm tra cookie `sb-access-token` **có tồn tại** hay không, và chỉ bảo vệ 4 route.
- RLS `auth.uid() = user_id` trên wallets, categories, debt_partners, transactions, chat_messages.
- Service role được dùng ở `/api/unparsed`, `src/app/actions/templates.ts`, edge function `notify`. Hai chỗ đầu
  **không kiểm tra đăng nhập**. Riêng server action nhận `userId` do client gửi lên.

### 3.2 Thiết kế đích (đã chốt 2026-11-15)
- **Mọi API route và server action** đều xác thực phiên đăng nhập ở server (gọi `supabase.auth.getUser(token)`), không tin
  `userId` do client gửi. Thiếu hoặc sai token thì trả 401.
- `proxy.ts` bảo vệ **mọi route trong nhóm `(main)`** (tính theo danh sách loại trừ, không liệt kê từng route), và chuyển về
  `/login` khi token không hợp lệ.
- Service role chỉ được dùng ở server, và chỉ sau khi đã xác thực xong người dùng.
- Phần riêng của đồng bộ ngân hàng (thêm `user_id` vào `raw_notifications` và `parser_templates`, sửa `/api/unparsed`, server
  action templates) **làm cùng lúc với tính năng đồng bộ ngân hàng**, không nằm trong đợt đại tu này (xem DECISIONS 2026-11-14).

## 4. Sơ đồ thành phần và luồng dữ liệu
**Trạng thái:** Luồng 1 và 2: ĐÃ CHỐT (2026-11-15). Luồng 3 (đồng bộ ngân hàng): ĐÃ CHỐT (2026-12-08, Q24-Q38; chi tiết ở `product/features/bank-notification-sync.md`).

```
                ┌──────────────────────── Trình duyệt (mobile / PC) ─────────────────────────┐
                │  Next.js pages (client components)                                         │
                │  Dashboard · Transactions+AI Chat · Debts · Categories · Analytics         │
                │  Unparsed · Templates                                                      │
                └───────┬───────────────────────┬──────────────────────────┬─────────────────┘
       (1) đọc trực tiếp,              (2) gửi câu chat            (3) xem thông báo lỗi, mẫu
       ghi qua hàm DB (rpc)                    │                     (service role)
       anon key + RLS                          ▼                          ▼
                │                  Next API /api/chat ──► Gemini   /api/unparsed, server actions
                │                  /api/suggest-icon ──► Gemini           │
                ▼                                                         ▼
        ┌──────────────────────────────── Supabase Postgres ─────────────────────────────────┐
        │ transactions ──trigger──► wallets.balance  +  wallet_balance_after (tính lại cả ví) │
        └───────────────────────────────────────▲─────────────────────────────────────────────┘
                                                │ (4) service role
   Điện thoại (app chuyển tiếp thông báo) ──POST x-secret──► Edge function `notify`
                                                  lưu raw_notifications → áp mẫu → tạo transaction
```

Các luồng:
1. **Ghi tay**: page đọc dữ liệu bằng Supabase. Ghi qua các hàm DB `save_transaction`, `delete_transaction`,
   `adjust_wallet_balance`. Trigger cập nhật số dư và kiểm tra ràng buộc.
2. **AI chat**: page gửi câu chat lên `/api/chat` (yêu cầu đăng nhập). Gemini trả JSON, app hiện thẻ xác nhận, người dùng
   bấm Lưu thì đi qua luồng 1. **AI không bao giờ tự ghi DB.**
3. **Đồng bộ ngân hàng** (chốt 2026-12-08): điện thoại (MacroDroid) gửi lên edge function `notify` kèm khóa đồng bộ riêng của
   tài khoản (`sync_keys`, chỉ lưu mã băm). `notify` lưu `raw_notifications`, áp `parser_templates` của tài khoản (mẫu gắn sẵn ví;
   **không còn parser cứng**). Khớp mẫu và có ví thì gọi hàm DB `save_synced_transaction` (chỉ service role): chống trùng, khớp
   giao dịch tự ghi trong ±2 giờ, nếu không thì tạo 1 dòng `source = notification`. Không khớp thì hiện ở Unparsed. Chỉ cảnh báo,
   không tự sửa, khi ví thường âm hoặc lệch số dư ngân hàng.

## 5. Cách triển khai
**Trạng thái:** ĐÃ CHỐT (2026-11-15). Hướng Q7 = A, duyệt ở Q10. Chi tiết: `docs/reference/deployment.md`

- Frontend: Vercel tự deploy khi có commit lên `main`. Đợt đại tu làm trên nhánh riêng và chỉ merge vào `main` khi nghiệm thu.
- Database:
  - Dump schema production thành một migration baseline trong `supabase/migrations/`.
  - Từ đó trở đi **mọi thay đổi DB đều qua `supabase/migrations/`**. Các file `.sql` chạy tay cũ chuyển vào
    `supabase/legacy/` (chỉ để tham khảo).
  - Test migration ở Supabase local (Docker) trước, rồi mới `supabase db push` lên production. Push lên production phải
    hỏi trước, và phải có bản dump dữ liệu.
- Edge function: `supabase functions deploy notify --no-verify-jwt` (staging trước, production lúc nghiệm thu). Không còn `MY_SECRET`, `MY_USER_ID`: khóa nằm trong `sync_keys`.
