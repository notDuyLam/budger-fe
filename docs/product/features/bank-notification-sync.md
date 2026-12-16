# Đồng bộ thông báo ngân hàng

Trạng thái: **đang làm** (nhánh `bank-sync`, từ 2026-12-08). Phần "Hiện trạng" bên dưới mô tả bản thử nghiệm cũ (nhánh `bank-sync-wip`).

Màn hình (cũ): `/unparsed`, `/templates`.
Code: `supabase/functions/notify/`, `supabase/functions/_shared/templates.ts`, `src/lib/templates.ts`,
`src/app/actions/templates.ts`, `src/app/api/unparsed/route.ts`

> Tính năng này chưa từng được mô tả trong tài liệu cũ. Nội dung dưới đây viết lại hoàn toàn từ code
> (phần lớn code đang ở trạng thái chưa commit).

## Hiện trạng (đọc từ code ngày 2026-11-14)

### Luồng
1. Trên điện thoại, một app chuyển tiếp thông báo gửi `POST` tới edge function `notify` với header `x-secret`
   và body `{ app, title?, text }`.
2. Edge function kiểm tra secret (so sánh constant-time), validate độ dài, rồi ghép `title + text`.
3. Tạo **khóa chống trùng** = SHA-256 của `app | nội dung | phút hiện tại`, rồi lưu vào `raw_notifications`.
   Bị trùng khóa thì trả `duplicate` và dừng.
4. Áp các **mẫu bóc tách** (`parser_templates`) đang bật, xét theo `priority` giảm dần. Mẫu dùng được khi tên app chứa `template.app`.
   Mẫu đầu tiên khớp sẽ được dùng.
   - Mẫu viết bằng placeholder `{amount}`, `{merchant}`, `{any}`. Loại mẫu: `expense`, `income`, `ignore`.
   - Mẫu `ignore`: đánh dấu là đã xử lý, không tạo giao dịch (dùng cho thông báo quảng cáo, OTP…).
5. Không có mẫu nào khớp thì thử các **parser viết cứng** (`parsers.ts`, kiểu "TK … -50,000 VND tai …").
   Code tự ghi chú là "cần mẫu thật".
6. Vẫn không khớp thì ghi `parse_error = 'no match'`, và thông báo hiện ở màn `/unparsed`.
7. Khớp thì tạo giao dịch `INCOME` hoặc `EXPENSE`, `source = 'notification'`, cho user cố định `MY_USER_ID`.
   **Ví được chọn bằng cách so tên app với tên ví. Không khớp thì lấy ví đầu tiên.**

### Màn Unparsed và Templates
- `/unparsed`: liệt kê các thông báo chưa đọc được. Người dùng tạo mẫu mới ngay từ một thông báo.
- `/templates`: quản lý mẫu (thêm, sửa, bật/tắt, độ ưu tiên).
- Lưu mẫu mới sẽ **parse lại** các thông báo cũ chưa đọc được nếu khớp mẫu đó, và tạo giao dịch tương ứng.

### Test
Có test Deno cho phần bóc tách: `parsers_test.ts`, `templates_test.ts`.

## Mức độ hoàn thành (đánh giá ngày 2026-11-14)

> **Phạm vi:** tính năng này **ngoài phạm vi đợt đại tu** (người dùng quyết ngày 2026-11-14). Không sửa code của nó cho tới
> khi có giai đoạn riêng. Các hướng đã duyệt cho nó (Q2 phần bảng thông báo, Q5 phần cảnh báo, Q6) chờ tới lúc đó.

| Thành phần | Tình trạng | Ghi chú |
|---|---|---|
| Code nằm ở đâu | **Chưa commit** | Toàn bộ là file chưa track hoặc đang sửa trong working tree. Vercel chưa deploy phần frontend của nó (Vercel chỉ deploy những gì đã commit lên `main`) |
| Edge function `notify` | Code xong khung: xác thực, lưu thô, chống trùng, áp mẫu, tạo giao dịch | **Chưa deploy** (xác nhận 2026-11-15: production không có edge function nào). Máy này chưa cài Deno nên chưa chạy được test |
| Bảng DB (3 migration) | Có file migration | **Chưa chạy trên production** (xác nhận 2026-11-15 bằng dump schema: production không có 2 bảng này) |
| Parser viết cứng | Mới là mẫu giả | Có hàm cho Vietcombank, Techcombank và một parser chung, nhưng code tự ghi chú "Placeholder, needs real samples". Chưa có mẫu thông báo thật nào |
| Mẫu do người dùng tạo (`parser_templates`) | Chạy được ở mức logic, có test | Đây mới là cơ chế chính. Parser cứng chỉ là phương án dự phòng |
| Màn `/unparsed`, `/templates` | Có giao diện, gọi được server action | Chưa có trong BottomNav trên mobile, chỉ có trong Sidebar trên PC (thay đổi chưa commit) |
| Huy hiệu "Synced" ở lịch sử giao dịch | Có (thay đổi chưa commit) | |
| App chuyển tiếp trên điện thoại | **Chưa có thông tin** | Không có cấu hình hay tài liệu nào trong repo |
| Chọn ví | Đoán theo tên, không khớp thì lấy ví đầu tiên | Hướng đã duyệt Q6 = A: mẫu chỉ định ví |
| Bảo mật | **Chưa an toàn** | Server action `saveTemplateAndReparse` nhận `userId` từ client và chạy bằng service role. Thiếu `userId` thì lấy user của **một ví bất kỳ** trong DB. `/api/unparsed` không kiểm tra đăng nhập. Hai bảng không có `user_id` |

**Kết luận:** tính năng mới ở mức **bản thử nghiệm (prototype)**. Logic bóc tách đã có, nhưng chưa có dữ liệu thật, chưa an
toàn và chưa rõ đã deploy tới đâu. Vì vậy mình đề xuất **chưa chốt luồng 3** trong ARCHITECTURE mục 4.

## Spec (duyệt 2026-12-08: Q24-Q38)
> Bản trình bày có sơ đồ người dùng đã duyệt: https://claude.ai/artifact/7Sc19nvhS1TNhQBLnZtpaH (riêng tư).
> Kế hoạch mốc S0-S4: `docs/history/roadmap.md`, mục "Đồng bộ ngân hàng".

### 1. Input
- **Từ điện thoại** (Android, MacroDroid, Q35): `POST <supabase>/functions/v1/notify`, header `x-sync-key: <khóa>`,
  **khuyên dùng** `text/plain`: body = nguyên văn thông báo, tên app ở query `?app=` (giữ đúng `+`, `&`, `"`); vẫn nhận form `{ app, title?, text }` hoặc JSON. Body hỏng vẫn được lưu
  nguyên văn với `status = unparsed`, lý do `invalid_*` (không mất thông báo), và **không bao giờ** được đem đi áp mẫu. `app` ≤ 100 ký tự, `title` ≤ 500, `text` ≤ 2000. Edge function deploy với `--no-verify-jwt`
  (điện thoại không có phiên đăng nhập; khóa thay cho đăng nhập).
- **Khóa đồng bộ** (Q27): mỗi tài khoản tối đa 1 khóa đang dùng, tạo ở web (màn Bank sync). Khóa chỉ hiện **một lần** lúc tạo;
  DB chỉ lưu mã băm SHA-256. Tạo khóa mới thì khóa cũ hết tác dụng ngay.
- **Mẫu bóc tách** do người dùng tạo/sửa ở web: `app` (khớp nếu tên app gửi lên **chứa** chuỗi này, không phân biệt hoa thường),
  `template`, loại `expense | income | ignore`, `wallet_id` (bắt buộc với thu/chi), `category_id` (tùy chọn), độ ưu tiên, bật/tắt.
  Chỗ trống: `{amount}` (bắt buộc với thu/chi), `{merchant}`, `{balance}`, `{ref}`, `{any}`. Có "mẫu có sẵn" cho VCB, MoMo,
  HSBC (Q34): người dùng bấm thêm rồi chọn ví.

### 2. Output (xử lý một thông báo, theo thứ tự)
1. Khóa sai hoặc thiếu: trả 401, **không lưu gì**.
2. Lưu nguyên văn (`title + text`) vào `raw_notifications` của đúng tài khoản.
3. Áp các mẫu đang bật của tài khoản đó (ưu tiên cao trước, mẫu tạo trước thắng khi bằng nhau). Mẫu đầu tiên khớp được dùng.
   - Không mẫu nào khớp: trạng thái `unparsed`, lý do "chưa có mẫu". Hiện ở Unparsed.
   - Mẫu `ignore`: trạng thái `ignored` (OTP, quảng cáo, chuyển nội bộ theo Q30).
   - Mẫu thu/chi chưa gắn ví, hoặc ví đã bị xóa: `unparsed`, lý do "mẫu chưa gắn ví" (Q28).
   - Số tiền đọc ra không phải số nguyên dương: `unparsed`, lý do "số tiền không hợp lệ".
4. Gọi hàm DB `save_synced_transaction` (Q26). Trong **một transaction**, khóa theo tài khoản:
   - **Chống trùng** (Q6, Q31): là trùng nếu đã có thông báo đã xử lý (`created`/`matched`) của cùng tài khoản có
     (a) cùng `{ref}`; hoặc nếu không có ref: (b) cùng nguyên văn trong 24 giờ khi thông báo có `{balance}`, (c) cùng nguyên văn
     trong 10 phút khi không có. Trùng thì trạng thái `duplicate`, không ghi tiền, vẫn xem được.
   - **Khớp giao dịch tự ghi** (Q25): tìm giao dịch `source` khác `notification` (trừ ADJUSTMENT), cùng ví, **cùng ảnh hưởng
     lên ví** (chiều + số tiền; gồm cả chuyển ví, mỗi phía khớp một thông báo), chưa khớp phía ví này, tạo trong ±2 giờ;
     chọn dòng gần giờ nhất. Có thì gắn `bank_matched_at`, trạng thái `matched`,
     **không tạo dòng mới**.
   - Không thì tạo 1 giao dịch `INCOME`/`EXPENSE`, `source = 'notification'`, mô tả = `{merchant}` (không có thì tên app),
     danh mục của mẫu (Q29). Trạng thái `created`. Trigger tính số dư như mọi giao dịch khác.
5. Sau khi ghi (Q5, Q33), lưu vào dòng thông báo: ví thường có bị âm không; và nếu có `{balance}`: chênh lệch giữa số dư Budger
   và số dư ngân hàng (thẻ tín dụng: số dư ví = − dư nợ).
- **Web**: nhãn "Synced" cho dòng từ thông báo, nhãn "Bank ✓" cho dòng tự ghi đã khớp. Màn Bank sync: Unparsed (tạo mẫu từ một
  thông báo, bỏ qua), Mẫu, Khóa. Lưu mẫu mới thì xử lý lại các thông báo `unparsed` của tài khoản (qua API server có `requireUser`,
  đọc lại nguyên văn đã lưu, không nhận số liệu từ client). Dashboard cảnh báo: ví thường âm do đồng bộ; lệch số dư ngân hàng
  (lần gần nhất của mỗi ví), kèm nút mở form sửa số dư; số giao dịch chưa phân loại; số thông báo Unparsed.
  **Đã làm (S3, 2026-12-16)**, nằm trong thẻ đồng bộ đầu Dashboard:
  - Lệch số dư: lấy lần đọc số dư ngân hàng gần nhất của mỗi ví. **Chỉ so khi giao dịch của lần đọc đó vẫn là giao dịch mới nhất của ví**,
    khi đó so số dư Budger hiện tại với số dư ngân hàng. Có giao dịch sau đó (ghi bù, sửa số dư) thì không cảnh báo, chờ thông báo kế tiếp.
    Câu hiển thị: "Budger shows X, the bank says Y" (thẻ tín dụng nói theo dư nợ). Nút **Fix** mở form sửa ví với số dư = số dư ngân hàng
    và ghi chú "Match bank balance"; anh tự bấm Lưu (Q33). Số dư ví đổi trong lúc form mở thì không lưu, báo mở lại.
  - Ví thường đang âm mà có thông báo ghi vào ví đó: cảnh báo "is below zero".
  - Ví ẩn: tên vẫn hiện, số tiền che "••••".

### 3. Ràng buộc
- Mọi bảng mới/sửa có `user_id` + RLS `auth.uid() = user_id` (D2). Web chỉ đọc/sửa của chính mình.
- `save_synced_transaction` chỉ role `service_role` gọi được. Service role chỉ dùng ở edge function và ở API server sau `requireUser`.
- Số tiền là số nguyên VND > 0. Đọc số: bỏ đuôi thập phân 2 chữ số (`,00`/`.00`), rồi bỏ mọi dấu ngăn cách.
- Giới hạn 60 thông báo/phút mỗi tài khoản (BUG-037): vượt thì edge function trả 429 và **không lưu** (thông báo đó mất; điện thoại thật chỉ vài thông báo/phút). Khóa lộ thì tạo khóa mới.
- Ghi tay đúng lúc ngân hàng ghi cùng khoản (BUG-041): sau khi lưu app kiểm lại; trùng thì hỏi bỏ dòng của mình (giữ dòng ngân hàng) hay giữ cả hai. Dòng của mình đã được thông báo khác khớp vào thì không xóa.
- Một giao dịch ngân hàng không bao giờ tạo quá 1 dòng tiền, kể cả khi điện thoại gửi lặp, gửi cùng lúc, hoặc xử lý lại Unparsed.
- Phản hồi cho điện thoại trong vòng vài giây; lỗi DB trả 500 để MacroDroid có thể gửi lại (gửi lại bị chặn trùng ở bước 4).
- Lệnh Supabase cho staging luôn ghi rõ project staging (CLI đang link production).

### 4. Điều không được làm
- Không đoán ví, không lấy ví đầu tiên, không đoán số tiền.
- Không tin `user_id` hay số liệu bóc tách do client gửi lên.
- Không tự tạo dòng điều chỉnh khi lệch số dư (Q33): chỉ cảnh báo.
- Không gửi nội dung thông báo ra dịch vụ ngoài (Gemini…).
- Không lưu khóa đồng bộ gốc trong DB, không ghi khóa vào log.
- Không chạm production trước nghiệm thu (S4).

### 5. Test chính (tiêu chí)
| # | Kịch bản | Kỳ vọng | Loại test |
|---|---|---|---|
| N1 | Mẫu VCB/MoMo/HSBC trên mọi mẫu thật thu ở S1 | Đúng số tiền, chiều, ref, số dư | Vitest |
| N2 | Khóa sai / thiếu | 401, không có dòng mới | E2E staging |
| N3 | Gửi 1 thông báo chi 20k, mẫu gắn ví A | Ví A giảm đúng 20.000, 1 dòng Synced | E2E staging |
| N4 | Gửi lặp cùng thông báo (cả gửi đồng thời) | Vẫn 1 dòng | pgTAP + E2E |
| N5 | Đã tự ghi 20k ví A, 1 giờ sau ngân hàng báo 20k | Không thêm dòng; dòng tự ghi có "Bank ✓" | pgTAP + E2E |
| N6 | Mẫu chưa gắn ví | Unparsed, số dư không đổi | E2E |
| N7 | Tài khoản B đọc thông báo/mẫu/khóa của A | Không thấy | pgTAP |
| N8 | Số dư ngân hàng khác Budger | Dashboard báo đúng ví, đúng số chênh | E2E |
| N9 | Lưu mẫu mới khi có 2 thông báo Unparsed giống hệt | Tạo 1 dòng, dòng kia `duplicate` | E2E |

## Vấn đề đã biết
- Không xác định được ví thì **rơi vào ví đầu tiên**, có thể ghi nhầm ví mà không ai biết. Xem Q6.
- Chống trùng theo phút: 2 giao dịch giống hệt nhau trong cùng một phút sẽ mất một, còn một thông báo bị gửi lặp vắt qua ranh giới phút thì bị ghi 2 lần. Xem Q6.
- Không kiểm tra số dư âm. Xem Q5.
- `/api/unparsed` và các server action dùng service role, không kiểm tra đăng nhập. `raw_notifications` và `parser_templates`
  không có `user_id`, và RLS cho mọi user đọc toàn bộ. Xem Q2.
- (Cũ) Hiện trạng ở trên là bản thử nghiệm; bản hiện tại theo Spec. App chuyển tiếp: MacroDroid (`reference/macrodroid-setup.md`).
- **Ghi tay SAU khi thông báo đã tới** (Q39, đã làm 2026-12-16): khi Lưu một khoản thu/chi **mới** (form hoặc thẻ AI) mà đã có dòng
  Synced cùng ví, cùng loại, cùng số tiền trong ±2 giờ, app hỏi **[Cập nhật dòng ngân hàng]** (giữ số tiền/ví/loại của ngân hàng, lấy
  mô tả, danh mục, ghi chú vừa nhập) / **[Ghi mới]** / Hủy. Sửa giao dịch cũ, chuyển ví, nợ thì không hỏi. Lỗi khi tra thì lưu như thường.
- **Tóm tắt khi vào lại app** (Q40, Q41): thẻ đầu Dashboard liệt kê các khoản ngân hàng đã ghi mà anh chưa xem (khoản `created`),
  số khoản ngân hàng xác nhận khoản anh đã tự ghi (`matched`), số thông báo chưa đọc được (link Bank Sync). Khoản thu/chi chưa có danh mục
  có ô chọn ngay tại chỗ (chỉ danh mục cùng loại). **Done** đánh dấu đã xem trong DB (`reviewed_at`); còn khoản chưa phân loại thì nhắc
  một lần, bấm lần nữa là bỏ qua. Nút chuông có số đếm = chưa xem + chưa đọc được.
