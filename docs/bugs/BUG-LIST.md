# BUG-LIST: danh sách bug

> Cách ghi: `docs/bugs/README.md`. Các bug dưới đây được ghi khi **đọc code** ngày 2026-11-14, chưa tái hiện bằng test.
> Những lỗi mà đợt đại tu sẽ sửa tận gốc (logic trả nợ, số dư âm, sửa số dư, đăng nhập) **không** ghi ở đây.
> Chúng nằm trong `docs/history/roadmap.md`, và sẽ được kiểm lại trong giai đoạn bug.

## Tổng hợp
| ID | Tiêu đề | Mức | Trạng thái | Khu vực | Nguồn |
|---|---|---|---|---|---|
| BUG-001 | AI tự chọn ví khi câu chat không nói ví, không báo cho người dùng | Trung bình | Đã sửa | AI | Đọc code |
| BUG-002 | AI quy đổi `due_date` theo ngày UTC, lệch 1 ngày nếu chat trước 7h sáng | Thấp | Mới | AI | Đọc code |
| BUG-003 | Dashboard và Analytics không cập nhật ngay sau khi tạo giao dịch | Thấp | Mới | Dashboard, Analytics | Test vòng 4 |
| BUG-004 | Hai danh mục mặc định cùng tên "Khác" (thu và chi) gây chọn nhầm khi giao diện dùng chung | Thấp | Mới | Danh mục, AI | Đọc code |
| BUG-005 | Tính lại "số dư sau giao dịch" duyệt toàn bộ giao dịch của ví mỗi lần ghi, sẽ chậm dần | Thấp | Mới | DB | Đọc code |
| BUG-006 | Tên đối tác nợ không có ràng buộc unique trong DB, chỉ chặn ở client | Thấp | Mới | Nợ | Đọc code |
| BUG-007 | AI trả số tiền không hợp lệ thì app âm thầm đổi thành 0đ thay vì báo lỗi | Trung bình | Đóng | AI | Đọc code (M1), có test |
| BUG-008 | AI trả loại giao dịch lạ thì app âm thầm đổi thành Chi (EXPENSE) | Trung bình | Đã sửa | AI | Đọc code (M1), có test |
| BUG-009 | Danh mục AI trả về không khớp thì app âm thầm lấy danh mục đầu tiên | Trung bình | Đã sửa | AI | Đọc code (M1), có test |
| BUG-010 | Xóa ví (hoặc đối tác) đang có khoản nợ đã trả bị DB từ chối; chưa có quy tắc rõ cho việc xóa ví có giao dịch | Trung bình | Đã sửa | Ví, Nợ | M2 (đọc code) |
| BUG-011 | Hai thiết bị cùng tạo đối tác mới trùng tên cùng lúc thì ra 2 đối tác | Thấp | Mới | Nợ | Reviewer M2 |
| BUG-012 | Hai lần lưu nhiều dòng trên 2 ví theo thứ tự ngược nhau có thể deadlock (Postgres tự hủy một bên, dữ liệu nguyên vẹn, người dùng thấy lỗi) | Thấp | Mới | DB | Reviewer M2 |
| BUG-013 | Chỉ đổi thời điểm giao dịch khi đang có thao tác song song có thể làm "số dư sau giao dịch" hiển thị cũ (số dư ví vẫn đúng) | Thấp | Mới | DB | Reviewer M2 |
| BUG-014 | Giao dịch chuyển ví có ví đích đã bị xóa thì không sửa được nữa, chỉ xóa được | Thấp | Mới | Giao dịch | Reviewer M2 |
| BUG-015 | Mạng chập chờn: DB đã lưu nhưng mất phản hồi, người dùng bấm Lưu lại thì giao dịch bị ghi 2 lần | Trung bình | Đã sửa | Giao dịch, AI | Reviewer M3 |
| BUG-016 | Sửa ví (số dư + tên/cờ) chạy 2 lệnh rời, lệnh sau lỗi thì số dư đã đổi mà tên/cờ chưa đổi | Thấp | Đã giảm nhẹ | Ví | Reviewer M3 |
| BUG-017 | Hai dòng của ca trả hộ (chi tiêu + đi vay) không liên kết: xóa một dòng không đụng dòng kia | Thấp | Mới | Giao dịch, AI | Reviewer M3 |
| BUG-018 | Form trả nợ: đối tác vừa nợ mình vừa được mình nợ thì khoản mặc định có thể sai chiều | Thấp | Mới | Nợ | Reviewer M3 |
| BUG-019 | Cách chia trên thẻ AI trả nợ tính lúc tạo thẻ, DB chia lại lúc lưu, có thể khác nếu thiết bị khác vừa ghi | Thấp | Mới | AI, Nợ | Reviewer M3 |
| BUG-020 | "Seed demo data" gọi nhiều hàm DB rời, lỗi giữa chừng để lại nửa dữ liệu demo | Thấp | Mới | Dashboard | Reviewer M3 |
| BUG-021 | Quay lại tab trình duyệt thì form giao dịch đang mở (tạo mới hoặc sửa) bị âm thầm đặt lại ví, ví đích, danh mục về mặc định | Cao | Đã sửa | Giao dịch | Test cũ (B1, mục A2) |
| BUG-022 | Nút "AI gợi ý icon" lỗi (401, hết quota, mất mạng) thì im lặng, không báo gì | Thấp | Đã sửa | Danh mục | Test cũ (B1, mục B12) |
| BUG-023 | Lịch sử chat: ngày mặc định tính theo UTC (mở trước 7h sáng ra ngày hôm qua); chế độ Năm/Tất cả chỉ lấy 250 tin cũ nhất | Thấp | Đã sửa | AI | Test cũ (B1, mục B15) |
| BUG-024 | Form tạo ví còn bong bóng "required" mặc định của trình duyệt thay vì lỗi dạng chữ | Thấp | Đã sửa | Ví | Test cũ (B1, mục B17) |
| BUG-025 | Form giao dịch còn 2 ô chọn HTML gốc (Debt Partner, Debt to repay), không dùng Select chung | Thấp | Đã sửa | Giao dịch | Test cũ (B1, mục B18) |
| BUG-026 | `npm run dev` (Turbopack) bỏ lại hàng trăm worker node khi dùng trình duyệt thật, ngốn RAM (845 worker, 9 GB) | Thấp | Đã xác nhận | Môi trường dev | Kịch bản T9 |
| BUG-027 | Lỗi AI hiện câu kỹ thuật kèm "❌ Error:", không nói người dùng nên làm gì | Thấp | Đã sửa | AI | Người dùng |
| BUG-028 | Thẻ xác nhận của AI luôn nền tối dù đang Light mode; vài chữ dùng màu không tồn tại (`*-450`) nên mất màu | Thấp | Đã sửa | AI | Người dùng |
| BUG-029 | Thẻ AI chuyển ví: ví đích do app đoán (câu chat không nói) không được ghi "(guessed)" và không đổi được trên thẻ | Thấp | Mới | AI | Reviewer 2026-12-07 |
| BUG-030 | Xóa ví đúng lúc thiết bị khác đang lưu giao dịch vào ví đó (chưa commit) có thể xóa luôn giao dịch vừa ghi | Thấp | Mới | Ví, DB | Reviewer 2026-12-07 |
| BUG-031 | Client tự sửa (ngoài app) chèn trước mã lần lưu rỗng vào `save_requests` thì lần lưu dùng mã đó trả "thành công" mà không ghi (chỉ tự hại chính mình) | Thấp | Không sửa | DB | Reviewer 2026-12-07 |
| BUG-032 | Đọc số tiền bỏ mọi dấu: "5,100,000.00" thành 510.000.000 (code mẫu cũ, chưa chạy) | Trung bình | Đã sửa (S2) | Đồng bộ ngân hàng | Reviewer S1 |
| BUG-033 | Người dùng xóa được thông báo đã ghi tiền, làm hỏng chống trùng (gửi lại sẽ ghi lần 2) | Trung bình | Đã sửa (S2) | Đồng bộ ngân hàng | Reviewer S1 |
| BUG-034 | Dòng body hỏng (`app = "(invalid)"`) có thể bị xử lý lại thành giao dịch rác khi lưu mẫu mới | Trung bình | Đã sửa (S2) | Đồng bộ ngân hàng | Reviewer S1 |
| BUG-035 | Chưa quy định xử lý các thông báo `pending` thu ở S1 khi bật S2 | Thấp | Đã sửa (S2: chỉ xử lý khi bấm "Process waiting") | Đồng bộ ngân hàng | Reviewer S1 |
| BUG-036 | Còn quyền mặc định TRUNCATE/REFERENCES/TRIGGER của anon/authenticated trên 3 bảng mới (PostgREST không gọi được) | Thấp | Đã sửa (S2) | DB | Reviewer S1 |
| BUG-037 | Không giới hạn số lần gửi tới `notify` (khóa lộ thì ghi được không giới hạn; cách xử lý: tạo khóa mới) | Thấp | Đã sửa (2026-12-17) | Đồng bộ ngân hàng | Reviewer S1 |
| BUG-038 | Mẫu chi có thể gắn danh mục loại thu (trigger chỉ kiểm chủ sở hữu) | Thấp | Đã sửa (S2) | Đồng bộ ngân hàng | Reviewer S1 |
| BUG-039 | Sửa số tiền/ví của dòng đã khớp ngân hàng thì nhãn "Bank ✓" vẫn giữ (chỉ hiển thị) | Thấp | Đã sửa (2026-12-17) | Đồng bộ ngân hàng | Reviewer S2 |
| BUG-040 | "Process waiting" xử lý tuần tự tối đa 500 dòng, có thể quá giờ chạy của Vercel (phần đã xử lý vẫn đúng, bấm lại là xong) | Thấp | Đã sửa (S3) | Đồng bộ ngân hàng | Reviewer S2 |
| BUG-041 | Ghi tay đúng lúc thông báo ngân hàng cùng khoản đang được xử lý (cách nhau dưới 1 giây): cả hai bên đều chưa thấy nhau nên ghi 2 dòng. S3 (đối soát số dư) sẽ phát hiện | Thấp | Đã sửa (2026-12-17) | Đồng bộ ngân hàng | Reviewer S2b |
| BUG-042 | App chạy bằng `npm run dev:staging` báo "Sorry, I couldn't understand that" cho mọi câu chat khi agent đang build để test (hai bên dùng chung thư mục `.next`) | Trung bình | Đã sửa: `dev:staging` dùng `.next-staging` | người dùng 2026-12-18 |
| BUG-043 | Thẻ đồng bộ trên Dashboard: đổi danh mục rồi bấm Done ngay thì thẻ biến mất rồi hiện lại (lần tải cũ về sau ghi đè); DB vẫn đúng | Thấp | Đã sửa: bỏ kết quả của lần tải cũ | E2E Q40 chập chờn 2/6 |

## Chi tiết

### BUG-001: AI tự chọn ví khi câu chat không nói ví
- Mức: Trung bình      - Trạng thái: Mới
- Khu vực: AI Assistant (`src/app/api/chat/route.ts`, prompt mục 3)      - Nguồn: đọc code
- Các bước tái hiện: 1. Có từ 2 ví trở lên. 2. Chat "mua bánh mì 20k".
- Mong đợi: thẻ xác nhận cho thấy rõ ví là **do app đoán** (hoặc dùng một ví mặc định do người dùng đặt), để không lưu nhầm ví.
- Thực tế: AI chọn ví "có khả năng nhất" hoặc ví đầu tiên, và thẻ hiện như thể người dùng đã chỉ định ví đó.
- Bằng chứng: chưa có test.

### BUG-002: `due_date` lệch ngày do dùng UTC
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: AI (`route.ts`, `new Date().toISOString()` trong prompt)      - Nguồn: đọc code
- Các bước tái hiện: 1. Lúc 6h sáng giờ Việt Nam (tức 23h hôm trước theo UTC), chat "vay Nam 500k mai trả".
- Mong đợi: hạn trả là ngày mai theo giờ Việt Nam.
- Thực tế (dự đoán): hạn trả là hôm nay.

### BUG-003: Dashboard và Analytics cập nhật trễ
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: Dashboard, Analytics      - Nguồn: test vòng 4 (`docs/archive/bug_list_and_changes_4.md`)
- Các bước tái hiện: 1. Tạo giao dịch. 2. Chuyển sang Dashboard hoặc Analytics.
- Mong đợi: số liệu mới hiện ngay.
- Thực tế: có độ trễ nhẹ trước khi cập nhật.

### BUG-004: Trùng tên danh mục "Khác"
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: Danh mục (`handle_new_user` trong `supabase/schema.sql`), AI map danh mục      - Nguồn: đọc code
- Thực tế: hai dòng "Khác" hiện giống nhau trong danh sách chọn dùng chung.

### BUG-005: Tính lại lịch sử số dư chậm dần
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: `recalculate_wallet_balances` (`supabase/legacy/migration_phase7_balance_history.sql`, nay nằm trong baseline)      - Nguồn: đọc code
- Thực tế: mỗi lần thêm, sửa hoặc xóa một giao dịch đều cập nhật lại **mọi** giao dịch của ví đó. Chi phí tăng theo số giao dịch.

### BUG-006: Trùng tên đối tác nợ
- Mức: Thấp      - Trạng thái: Mới
- Khu vực: `debt_partners`      - Nguồn: đọc code
- Thực tế: hai thao tác tạo cùng lúc (ví dụ AI và form) có thể tạo 2 đối tác cùng tên.

### BUG-007: Số tiền không hợp lệ thành 0đ
- Mức: Trung bình      - Trạng thái: Đã xác nhận
- Khu vực: `src/lib/ai/normalize-transaction.ts` (`validateAndNormalize`)      - Nguồn: đọc code ở M1
- Thực tế: `amount` không phải số hoặc âm thì bị đặt thành 0. Thẻ xác nhận hiện 0đ và vẫn lưu được (DB đang cho phép `amount = 0`).
- Mong đợi: báo "không đọc được số tiền, hãy nói lại". Không bao giờ tạo giao dịch 0đ.
- Bằng chứng: test Vitest "HIỆN TẠI (BUG-007)".

### BUG-008: Loại giao dịch lạ thành Chi
- Mức: Trung bình      - Trạng thái: Đã xác nhận
- Khu vực: `normalize-transaction.ts`      - Nguồn: đọc code ở M1
- Thực tế: `type` ngoài danh sách cho phép thì bị đặt thành EXPENSE mà không báo.
- Mong đợi: báo lỗi và để người dùng nói lại.
- Bằng chứng: test Vitest "HIỆN TẠI (BUG-008)".

### BUG-009: Danh mục không khớp thì lấy danh mục đầu tiên
- Mức: Trung bình      - Trạng thái: Đã xác nhận
- Khu vực: `normalize-transaction.ts`      - Nguồn: đọc code ở M1. Cùng kiểu lỗi với BUG-001 (ví)
- Thực tế: danh mục AI trả về không có trong danh sách thì app gán danh mục đầu tiên ("Ăn uống").
- Mong đợi: để trống danh mục và đánh dấu "cần chọn" trên thẻ xác nhận.
- Bằng chứng: test Vitest "HIỆN TẠI (BUG-001/BUG-009)".

### BUG-010: Xóa ví hoặc đối tác có khoản nợ đã trả bị từ chối
- Mức: Trung bình      - Trạng thái: Mới
- Khu vực: `supabase/migrations/20261115120000_money_logic.sql` (`tx_before_delete`, `tx_before_write`), nút xóa ví ở Dashboard
      - Nguồn: phát hiện khi viết M2
- Thực tế: xóa ví thì DB xóa dây chuyền mọi giao dịch của ví (`ON DELETE CASCADE`, có từ trước). Từ M2, nếu ví có khoản nợ đã
  có lần trả, DB từ chối (`DEBT_HAS_REPAYMENTS`) nên **không xóa được ví**. Tương tự, xóa đối tác có khoản nợ thì DB báo `PARTNER_REQUIRED`.
  Trước M2, xóa ví âm thầm xóa luôn lịch sử và có thể làm lệch số dư ví khác (giao dịch chuyển ví bị hoàn lại).
- Mong đợi: có quy tắc rõ (ví dụ: chỉ cho xóa ví không còn giao dịch, hoặc "ẩn ví" thay cho xóa) và giao diện báo lý do dễ hiểu.
  Đụng tới tiền và DB nên phải hỏi người dùng trước khi sửa.
- Reviewer M2 (#4) bổ sung: xóa ví A từng chuyển tiền sang ví B thì B bị trừ lại số đã chuyển, có thể báo
  `INSUFFICIENT_BALANCE` của ví B mà người dùng không hiểu vì sao; còn xóa ví đích thì ví nguồn vẫn bị trừ (không đối xứng).
  Lần trả nằm ở ví khác với khoản nợ thì khóa ngoại cũng chặn. Riêng **xóa cả tài khoản** thì đã sửa ở M2 (test 006).
- Bằng chứng: đọc code; sẽ viết test ở B2.

### BUG-011 đến BUG-014: phát hiện mức thấp của reviewer M2
- Nguồn: báo cáo reviewer M2 (mục #9b, #9c, #9d, #11). Chi tiết ở `docs/history/changelog.md` (báo cáo M2).
- BUG-011: `save_transaction` tìm tên đối tác rồi mới tạo, không có ràng buộc unique (liên quan BUG-006).
- BUG-012: khóa ví được sắp theo id trong từng dòng, nhưng giữa các dòng của một lần lưu thì theo thứ tự đầu vào.
- BUG-013: khi phần chênh lệch của ví bằng 0, ví không bị khóa trước khi tính lại lịch sử.
- BUG-014: trigger chỉ cho phép thiếu ví đích khi đang xóa ví đích; sửa dòng đó sau này báo `INVALID_TRANSFER`.

### BUG-015 đến BUG-020: phát hiện của reviewer M3
- Nguồn: báo cáo reviewer M3 (mục #3, #1, #6, #9, #10, #11). Chi tiết ở `docs/history/changelog.md` (báo cáo M3).
- BUG-015 (Trung bình): nút Lưu đã khóa khi đang lưu nên bấm đúp không trùng. Còn ca RPC đã commit mà phản hồi mất (4G yếu):
  app báo lỗi, người dùng bấm lại thì ghi 2 lần. Sửa tận gốc cần thêm "khóa chống trùng" vào `save_transaction` (đổi DB, **phải hỏi**,
  đưa vào danh sách cuối B2). Tạm thời: lỗi mạng hiện câu "check History before saving again".
- BUG-016 (Thấp, đã giảm nhẹ ở M3): khi **bật** cờ thẻ tín dụng thì đổi cờ trước rồi mới điều chỉnh (để nhập số âm được); trường hợp khác
  điều chỉnh trước. Vẫn là 2 lệnh rời; gộp thành một hàm DB `update_wallet` cần hỏi (đổi DB).
- BUG-017: spec chưa nói; đề xuất cảnh báo khi xóa một dòng "Paid on my behalf", hoặc thêm liên kết giữa 2 dòng (đổi DB).
- BUG-018: form hiện nhãn "They owe you / You owe" nhưng dễ bỏ sót; đề xuất nhóm khoản nợ theo chiều.
- BUG-019: tiền vẫn đúng (DB khóa và chia lại); chỉ là hiển thị có thể khác. Đề xuất gọi lại `plan_repayment` ngay trước khi lưu.
- BUG-020: chỉ ảnh hưởng dữ liệu demo.

### BUG-021: Quay lại tab thì form giao dịch bị đặt lại ví và danh mục
- Mức: Cao      - Trạng thái: Đã xác nhận (đọc code + mã nguồn thư viện; chưa có test tự động)
- Khu vực: Giao dịch (`transactions/page.tsx`, `AuthProvider.tsx`)      - Nguồn: test cũ, B1 mục A2 (V1 BUG-02, V2 2.1, V3 CRITICAL-01)
- Các bước tái hiện: 1. Mở form thêm giao dịch (hoặc sửa một giao dịch cũ), chọn ví thứ hai và một danh mục. 2. Chuyển sang tab
  hay app khác (ví dụ mở app ngân hàng xem số tiền). 3. Quay lại, bấm Lưu.
- Mong đợi: form giữ nguyên ví và danh mục đã chọn.
- Thực tế: mỗi lần tab hiện lại, thư viện Supabase phát sự kiện `SIGNED_IN` (`_onVisibilityChanged` → `_recoverAndRefresh`).
  `AuthProvider` gán `user` bằng một object mới, nên các trang chạy lại `fetchInitialData`. Hàm này gọi `setValue` đặt lại `walletId`,
  `toWalletId`, `categoryId` về ví và danh mục đầu tiên, kể cả khi form đang mở. Bấm Lưu thì giao dịch vào **nhầm ví**; sửa giao dịch cũ
  thì giao dịch bị **chuyển sang ví khác**. Ngoài ra mọi trang tải lại toàn bộ dữ liệu mỗi lần đổi tab.
- Hướng sửa đề xuất (giao diện, không đổi DB): chỉ chạy lại khi `user.id` đổi (không phải khi object `user` đổi), và chỉ đặt giá trị mặc định
  cho form khi mở form.
- Bằng chứng: E2E `e2e/bugs.spec.ts` "BUG-021" (đánh dấu `test.fail` tới khi sửa). Chạy trên staging 2026-12-07: chọn "Bank",
  phát sự kiện tab hiện lại, ví trong form nhảy về "Ví tiền mặt".
- Đã sửa: `AuthProvider` giữ nguyên object `user` khi Supabase phát lại SIGNED_IN cho cùng người dùng, nên các trang không
  tải lại và form không bị đặt lại. Test `e2e/bugs.spec.ts` "BUG-021" giờ xanh (đã bỏ `test.fail`).
- Sửa ở commit: (commit sửa bug 2026-12-07, xem `git log`)

### BUG-022 đến BUG-025: phát hiện khi kiểm lại bug cũ (B1)
- BUG-022: `suggestCategoryIcon` bỏ qua phản hồi lỗi (`res.ok` sai) và lỗi mạng chỉ ghi console. Đề xuất: toast "Couldn't suggest an icon".
- BUG-023: `selectedHistoryDay`/`selectedHistoryMonth` lấy từ `toISOString()` (giờ UTC). Truy vấn sắp xếp tăng dần rồi `limit(250)`,
  nên ở chế độ Năm/Tất cả khi có hơn 250 tin thì tin mới nhất không hiện. Đề xuất: lấy ngày theo giờ máy; sắp giảm dần rồi đảo lại.
- BUG-024: ô "Wallet Name" ở form tạo ví có thuộc tính `required`, trình duyệt chặn trước khi Zod chạy. Đề xuất: bỏ `required`.
- BUG-025: thay 2 `<select>` bằng `Select` trong `components/ui/select.tsx` (giữ `data-testid` cho E2E).


### BUG-026: `npm run dev` bỏ lại hàng trăm worker node
- Mức: Thấp (chỉ ảnh hưởng máy dev, không ảnh hưởng app thật trên Vercel)      - Trạng thái: Đã xác nhận
- Khu vực: môi trường dev (Next 16.2.9 + Turbopack)      - Nguồn: kịch bản T9, gặp lại khi chạy E2E ngày 2026-12-07
- Thực tế: một lượt E2E 1,4 phút với `next dev` để lại 845 process `node .next/dev/build/<hash>.js` mồ côi, chiếm 9,4 GB RAM.
  Mở trang bằng curl thì chỉ có 1 worker, nên lỗi chỉ hiện khi trình duyệt thật tải trang. Log có cảnh báo Turbopack đã xóa cache vì lỗi nội bộ.
- Đã giảm nhẹ: E2E chạy bằng bản build (`next build && next start`), không còn sót process.
- Đề xuất: thử `next dev --webpack`, hoặc nâng Next khi có bản vá. Dọn tay: tắt mọi process node có `.next\dev\build` trong dòng lệnh.
- Đã sửa (2026-12-07): BUG-022 báo toast khi gợi ý icon lỗi; BUG-023 ngày mặc định theo giờ máy, lấy 250 tin mới nhất;
  BUG-024 bỏ `required`; BUG-025 dùng `Select` chung (thêm `disabled` cho Select), E2E chọn đối tác bằng Select.

### BUG-027, BUG-028: người dùng báo ngày 2026-12-07 (đã sửa)
- BUG-027: `/api/chat` trả thêm `code` (BUSY, UNREADABLE, NOT_CONFIGURED, EMPTY); client đổi thành câu dễ hiểu qua
  `src/lib/ai/error-message.ts`, gợi ý thử lại, viết lại câu hoặc nhập tay ở tab History. Phản hồi lỗi không phải JSON (502) không còn làm vỡ câu.
  Kiểm: Vitest `aiErrorMessage`, E2E "Lỗi AI hiện câu dễ hiểu".
- BUG-028: thẻ dùng màu theo theme (`bg-card`, `text-foreground`, `text-muted-foreground`). Kiểm: E2E "Thẻ AI ... Light mode".

### Reviewer đợt sửa bug 2026-12-07 (0 cao)
- #1 (Trung bình) Code lên trước migration thì sửa ví lỗi: đã sửa, chỉ gửi `is_interest_bearing` khi đổi; thêm vào checklist triển khai.
- #2 (Thấp) Sửa giao dịch chỉ đổi loại không hỏi lại: đã sửa (hỏi khi số tiền hoặc loại đổi).
- #3 (Thấp) Truy vấn nhắc ví sinh lời có thể bị cắt 1000 dòng: đã sửa (mỗi ví lấy 1 dòng).
- #4 (Thấp) Không tắt được nhắc khi số dư vẫn đúng: chưa làm, BACKLOG R4 (cần duyệt vì đổi DB).
- #5 (Thấp) Câu hỏi sai với khoản người khác trả hộ: đã sửa (hỏi như đi vay).
- #6 (Thấp) Chốt chặn E2E tin giá trị tự khai: đã sửa (địa chỉ production phải đúng dạng, sai là dừng).

### Đợt sửa bug Trung bình ngày 2026-12-07 (người dùng duyệt toàn bộ đề xuất)
- BUG-001: thẻ AI ghi "Wallet (guessed)" và có ô đổi ví khi câu chat không nói ví (`wallet_guessed` từ `validateAndNormalize`).
- BUG-007: **Đóng**. Số tiền 0 đã bị chặn sẵn: thẻ báo "couldn't read the amount", nút Lưu khóa.
- BUG-008: loại lạ thì `validateAndNormalize` trả `error`, thẻ hiện câu đó và khóa Lưu.
- BUG-009: danh mục không khớp thì để trống (cả server và client).
- BUG-010: trigger DB `wallet_before_delete` / `partner_before_delete` (migration `20261207130000`): ví hoặc đối tác đã có giao dịch
  thì không xóa được, câu báo gợi ý ẩn ví. Ví chỉ có dòng ADJUSTMENT vẫn xóa được. Xóa tài khoản (cascade) không bị chặn.
- BUG-015: `save_transaction(p_rows, p_request_id)` + bảng `save_requests`. Client dùng lại mã khi gửi lại đúng nội dung sau lỗi mạng;
  DB thấy mã đã xử lý thì trả kết quả cũ, không ghi lần hai (kể cả 2 lần gửi cùng lúc).
- Kiểm: Vitest (normalize, saveTransactions), E2E `e2e/bugs.spec.ts` BUG-001/008/009, BUG-010, BUG-015 trên staging.

### Reviewer đợt sửa bug Trung bình 2026-12-07 (0 cao)
- #1, #2 (Trung bình) mã lần lưu: đã sửa. Chỉ xóa mã khi lưu thành công (DB lỗi thì dòng mã bị hủy theo, dùng lại an toàn); mã hết hạn sau 2 phút.
- #3 → BUG-031 (Không sửa: RLS chặn user khác, chỉ tự hại được mình qua client tự sửa). #4 → BUG-030. #5 → BUG-029.
- #6 tài liệu DB: đã cập nhật `docs/reference/database.md`.

