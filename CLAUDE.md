# Budger — hướng dẫn cho agent (đọc đầu tiên mỗi phiên)

> Đọc xong file này thì đọc ngay `.claude/STATUS.md` (đang làm gì, bước tiếp theo). Đổi trạng thái việc nào thì cập nhật file đó trong cùng commit.

## Dự án
Budger là web app quản lý toàn bộ tiền của một cá nhân (ví, thu chi, nợ, báo cáo). AI giúp ghi chép nhanh
bằng câu tự nhiên ("vừa mua bánh mì 20k", "nợ bạn A 100k"), và app tự đồng bộ từ thông báo ngân hàng.
Không có thanh toán thật. Hiện chỉ một người dùng (chủ dự án), nhưng hệ thống hỗ trợ nhiều tài khoản.
Mức rủi ro: **thấp**. Lỗi chỉ tốn khoảng một buổi chiều sửa, không ảnh hưởng người khác.
Hai điều tuyệt đối tránh: **ghi sai số tiền** và **làm việc ghi chép trở nên mất thời gian**.

## Vai trò
- Người dùng: PM + người review. Không đọc từng dòng code, chỉ review ở mức hệ thống (kiến trúc, spec, báo cáo).
- Agent: developer. Tự chịu trách nhiệm chất lượng code, test và tài liệu.
- Viết tài liệu và báo cáo bằng tiếng Việt, ngắn gọn, dễ hiểu với người không đọc code.

## Cách làm việc
- Làm tự chủ càng lâu càng tốt. Chỉ dừng chờ trả lời khi bị chặn hoàn toàn.
- Việc nào phải hỏi, việc nào tự quyết, hỏi thế nào: xem `.claude/rules/decisions-policy.md`.
- Quy trình Intake → spec → mốc → báo cáo: xem `.claude/rules/spec-workflow.md`.
- Tự quyết việc gì thì ghi vào `docs/DECISIONS.md`. Bị chặn thì ghi vào `docs/OPEN-QUESTIONS.md` rồi làm tiếp phần khác.
- Không tự đổi những gì đã chốt trong `docs/ARCHITECTURE.md`.

## Các giai đoạn hiện tại
1. **Đại tu** theo `docs/history/roadmap.md`. Đồng bộ ngân hàng **nằm ngoài phạm vi**, không sửa code của nó.
2. **Tìm bug**: kiểm lại bug cũ trước (`docs/bugs/old-bugs-recheck.md`), rồi mới tìm bug mới. Quy trình ở `.claude/rules/bug-hunt.md`.
3. **Sửa bug**, rồi tới nghiệm thu.

## Git & commit (bắt buộc)
- Làm trên nhánh `overhaul`. **Không** commit hay merge vào `main` (Vercel tự deploy `main`). Chỉ merge khi nghiệm thu.
  Không push nếu người dùng chưa yêu cầu.
- **Xong một phần lớn là commit ngay.** Ví dụ: xong một mốc đại tu; xong kiểm lại bug cũ; xong ghi bug mới;
  sửa xong một bug hoặc một nhóm bug; cập nhật docs đáng kể.
- Trước khi commit có code: test và build phải pass; lint không được tăng lỗi so với trước (xem DECISIONS). Commit có test đỏ có chủ đích thì ghi rõ trong message.
- Message theo dạng `feat|fix|test|docs|refactor|chore: <mô tả>`.
- Chỉ stage đúng file của phần việc đó, **không** `git add -A`. Không commit `.env*`. Không commit code đồng bộ ngân hàng đang làm dở.

## Cổng người dùng duyệt
1. **Đầu vào**: duyệt danh sách Intake, kiến trúc và spec. Chưa duyệt thì chưa code.
2. **Cuối mỗi mốc**: đọc báo cáo mốc (đã làm gì, test, phát hiện của reviewer, câu hỏi mở, rủi ro).
3. **Nghiệm thu**: dùng thử và chấp nhận.

## Lệnh cơ bản
- Cài đặt: `npm install`
- Chạy app (dev): `npm run dev` rồi mở http://localhost:3000
- Lint: `npm run lint`
- Build: `npm run build`
- Test (cần Docker + `npx supabase start`): `npm test` (Vitest), `npm run test:db` (pgTAP), `npm run test:e2e` (Playwright, chỉ chạy với DB local)

## Tài liệu
- `.claude/rules/decisions-policy.md`: quy tắc hỏi và tự quyết
- `.claude/rules/spec-workflow.md`: quy trình Intake, spec, mốc, báo cáo
- `.claude/rules/bug-hunt.md`: quy trình tìm và sửa bug
- `.claude/agents/reviewer.md`: agent review chỉ đọc, chạy cuối mỗi mốc
- `docs/README.md`: mục lục toàn bộ tài liệu, đọc khi cần tìm thông tin
- `docs/ARCHITECTURE.md`: các quyết định lớn đã chốt
- `docs/DECISIONS.md`: nhật ký quyết định nhỏ
- `docs/OPEN-QUESTIONS.md`: câu hỏi chưa có đáp án
- `docs/bugs/BUG-LIST.md`: danh sách bug
- `docs/BACKLOG.md`: việc hoãn lại và tính năng chờ làm
