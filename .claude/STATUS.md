# STATUS: theo dõi công việc (TODO / IN PROGRESS / DONE)

> **AI mới vào dự án: đọc `CLAUDE.md` trước, rồi đọc file này.** File này cho biết dự án đang ở đâu và bước tiếp theo là gì.
> Chi tiết của từng mục nằm trong các file được trỏ tới. File này chỉ tóm tắt, không lặp lại nội dung.
>
> **Luật cập nhật:** mỗi khi bắt đầu, xong hoặc bị chặn ở một việc, phải sửa file này **trong cùng commit** với việc đó.
> Cập nhật lần cuối: **2026-11-15**, sau khi xong M2 (logic tiền trong DB). Đang sang M3.

---

## 1. Tình hình hiện tại (đọc trong 1 phút)

- **Dự án:** Budger, web app quản lý tiền cá nhân (Next.js 16 + Supabase + Gemini). Hiện chỉ chủ dự án dùng. Mức rủi ro thấp.
  Ưu tiên số 1: **không bao giờ ghi sai số tiền**. Ưu tiên số 2: ghi chép phải nhanh.
- **Đang ở giai đoạn:** **Đại tu**. Đã xong M1 và **M2** (logic tiền trong DB, 163 test pgTAP). Tiếp theo: **M3 (nối giao diện và AI vào logic mới)**.
- **Dữ liệu production:** chỉ là dữ liệu test (Q18-Q20). Người dùng sẽ reset sau, **trước mắt để nguyên**. Không ghi gì lên production.
- **Thiết kế đã chốt:** `docs/ARCHITECTURE.md`, mục 1-5 ĐÃ CHỐT (riêng luồng 3 "đồng bộ ngân hàng" ở mục 4 thì chưa).
  **Không được tự đổi.**
- **Spec đã duyệt:** phần "Spec" trong `docs/product/features/` các file `transactions.md`, `dashboard-wallets.md`, `debts.md`, `auth-account.md`.
- **Kế hoạch:** `docs/history/roadmap.md`. Thứ tự: M1 → M2 → M3 → M4 → tìm bug (B1-B3) → triển khai, nghiệm thu.
- **Nhánh git:** `overhaul`. **Không** commit hay merge vào `main` (Vercel tự deploy `main`). Không push nếu chưa được yêu cầu.
- **Ngoài phạm vi:** tính năng **đồng bộ thông báo ngân hàng**. Code dở của nó đã được **cất ở nhánh `bank-sync-wip`** (commit `89f251d`,
  chỉ ở local). Có gì và cách lấy lại: `docs/reference/bank-sync-wip.md`. Working tree trên `overhaul` giờ sạch
  (còn `.claude/skills/`, `.vscode/`, `skills-lock.json` chưa track, là đồ của agent và editor, cứ để nguyên).

### Môi trường để chạy được
- Cần **Docker Desktop đang chạy**. Sau đó chạy `npx supabase start` (DB local ở `http://127.0.0.1:54321`).
- Các lệnh test: `npm test` (Vitest), `npm run test:db` (pgTAP), `npm run test:e2e` (Playwright). Test **chỉ** chạy trên DB local.
- Lint đang có **58 lỗi từ trước đại tu** (63 trước khi cất code đồng bộ ngân hàng). Luật: không được tăng thêm, file mới phải sạch (BACKLOG K3).
- **Cấm** dùng `--linked` với `test:db` hay `db reset`, vì sẽ chạm hoặc xóa production (`docs/reference/deployment.md`).

---

## 2. Bước tiếp theo

1. **Bắt đầu M3** (không cần chờ người dùng). Đọc trước: `docs/reference/database.md` (hàm DB, mã lỗi), spec `transactions.md`, `debts.md`,
   `dashboard-wallets.md`, `ai-assistant.md` (mục Q21/Q22). Giao diện cũ hiện ghi thẳng vào bảng nên sửa số dư ví và trả nợ đang lỗi trên local. Người dùng sẽ nhắn "tiếp" để bắt đầu. Danh sách việc ở mục TODO M2 bên dưới.
   Spec cần đọc: ARCHITECTURE 2.2, `transactions.md`, `debts.md`, `dashboard-wallets.md`.
2. (Đã xong 2026-11-15: Q9, baseline khớp production.) Project đã được link. Chỉ dùng `--linked` cho lệnh **đọc**.

---

## 3. Đang chờ người dùng

| Việc | Chờ gì | Ảnh hưởng |
|---|---|---|

---

## 4. IN PROGRESS
| Việc | Ghi chú |
|---|---|
| _(không có)_ | |

---

## 5. TODO

### M2: Logic tiền trong DB: **XONG** (xem mục DONE)

### M3: Nối giao diện và AI vào logic mới
- [ ] Form giao dịch, form ví, màn Nợ gọi hàm DB (rpc), không ghi trực tiếp nữa
- [ ] Hiện "còn nợ X / gốc Y", tag "Partially paid", "trả dư X", dòng "Adjustment" trong lịch sử
- [ ] AI thêm trường `repayment_direction`; thẻ xác nhận hiện khoản nợ được chọn và cách chia
- [ ] AI: ca trả hộ thành 2 dòng trên một thẻ (Q21); ca được bao ghi số tiền thật ra khỏi ví (Q22)
- [ ] Toast cho mọi lỗi từ DB. E2E: chi, chuyển ví, cho vay rồi trả 2 lần, điều chỉnh số dư; D8 với Gemini mock
- [ ] Reviewer → báo cáo → commit

### M4: Siết đăng nhập (ARCHITECTURE 3.2, không gồm đồng bộ ngân hàng)
- [ ] `proxy.ts` bảo vệ mọi route (dùng danh sách loại trừ), kiểm `exp` của JWT
- [ ] `/api/chat`, `/api/suggest-icon` xác thực bằng `getUser`, trả 401. Client gửi `Authorization: Bearer`
- [ ] Test A1-A5 → reviewer → báo cáo → commit

### Sau đại tu (`.claude/rules/bug-hunt.md`)
- [ ] B1: kiểm lại 30 mục trong `docs/bugs/old-bugs-recheck.md` → commit
- [ ] B2: tìm bug mới theo checklist → ghi `docs/bugs/BUG-LIST.md` → báo cáo → commit
- [ ] B3: sửa bug (Cao → Trung bình → Thấp), mỗi bug có test và commit. Đã có sẵn: BUG-001 đến BUG-009

### Triển khai (cổng nghiệm thu, phải hỏi trước)
- [ ] Dump và sao lưu production → hỏi: reset production trước hay chạy migration trên dữ liệu test hiện có → `migration repair` cho baseline
  → push migration → so số dư từng ví trước và sau (phải khớp tuyệt đối) → merge `overhaul` vào `main` → nghiệm thu

---

## 6. DONE
| Ngày | Việc | Commit |
|---|---|---|
| 2026-11-15 | **M2 xong**: migration logic tiền, hàm `save_transaction` / `delete_transaction` / `adjust_wallet_balance` / `create_wallet` / `plan_repayment`, 163 test pgTAP, diễn tập migration trên bản sao dữ liệu production (số dư không đổi), reviewer 13 mục (đã sửa mức cao và 4/5 mức trung bình; còn BUG-010 chờ chốt luật xóa ví) | (commit này) |
| 2026-11-15 | Người dùng trả lời Q18-Q22: dữ liệu production là dữ liệu test (sẽ reset sau, trước mắt để nguyên); duyệt Q21, Q22 | `44d151f` |
| 2026-11-15 | Intake Q12-Q17 xong. Cất code đồng bộ ngân hàng (Q12), kiểm dữ liệu production chỉ đọc (Q15), lưu câu mẫu AI (Q17). Phát sinh Q18-Q22 | `aa57764`, `89f251d` (nhánh `bank-sync-wip`) |
| 2026-11-15 | Q9: dump schema production (chỉ đọc), baseline khớp. Production chưa có cột `source`, chưa có gì của đồng bộ ngân hàng. M1 đóng | `16ad868` |
| 2026-11-15 | Tạo `.claude/STATUS.md` (file theo dõi này), CLAUDE.md trỏ tới nó | `85d76ec`, `b92e901` |
| 2026-11-15 | M1: DB local (Docker), migration baseline tạm và cột `source`, pgTAP 22 test (xác nhận lỗi D4), Vitest 9 test, Playwright 4 test có chặn production, reviewer đã chạy | `15755c8` |
| 2026-11-15 | Người dùng duyệt Q10 (chỉnh: được trả dư) và Q11 = A. ARCHITECTURE 2-5 chốt | `85d9bb3` |
| 2026-11-14 | Người dùng trả lời Q1-Q8 (Stack chốt, chọn A cho Q2-Q8). Đồng bộ ngân hàng đưa ra ngoài phạm vi. Viết spec, roadmap, hệ thống ghi bug, luật commit | `d6add23` |
| 2026-11-14 | Tái cấu trúc tài liệu: 6 doc cũ vào `docs/archive/`, tạo hệ thống docs mới và bộ quy tắc trong `.claude/` | `d6add23` |

---

## 7. Quyết định của người dùng cần nhớ (tóm tắt, nguồn đầy đủ: `docs/OPEN-QUESTIONS.md` mục "Đã trả lời")
- Sửa số dư ví thì tạo giao dịch `ADJUSTMENT`, không ghi đè (Q3).
- Trả nợ: lưu hướng tiền cố định, trả từng phần, atomic (Q4). Trả lớn hơn một khoản thì chia lần lượt vào các khoản cũ nhất (Q11). **Được trả dư** (Q10).
- DB chặn số dư âm cho ví thường. Giao dịch đồng bộ ngân hàng được miễn (Q5).
- Mọi API đều phải kiểm tra đăng nhập (Q2). Riêng phần của đồng bộ ngân hàng hoãn theo tính năng đó.
- Mọi thay đổi DB đều qua `supabase/migrations/` (Q7). Giao diện giữ tiếng Anh (Q8).
- Việc đụng tiền, DB, đăng nhập hay dữ liệu thật mà chưa có quyết định: phải hỏi trước (`.claude/rules/decisions-policy.md`).
