# Giai đoạn tìm và sửa bug (bắt đầu sau khi đại tu xong)

Cách ghi bug: `docs/bugs/README.md`. Commit theo luật trong `CLAUDE.md`.

## Nguyên tắc chung
- **Không bao giờ test trên dữ liệu thật của người dùng.**
- **DB chính từ 2026-12-18 là project `budger-staging` (ref `hqqnqbuwowcnuudhmphg`, file `.env.staging`).** Project `budger` cũ bỏ đi (người dùng tự xóa); không khôi phục, không đụng.
  Được test thẳng trên DB chính, nhưng: chỉ dùng tài khoản test đuôi `@budger.local` (E2E tự xóa hết sau mỗi lần chạy, `e2e/global-teardown.ts`);
  **không bao giờ** đọc-ghi dữ liệu của 2 tài khoản thật (gmail) trong test.
- **Cấm chạy test cần Docker** (`test:db`, `test:e2e`, `supabase start`) từ 2026-11-16: làm máy hết RAM. Agent chỉ chạy `npm test`, `npm run lint`, `npm run build`. Cần kiểm DB/giao diện thì viết kịch bản test thủ công và nhờ người dùng chạy. Kịch bản thủ công ghi vào `docs/bugs/test-sessions.md`, kết quả do người dùng báo lại.
  **Được** chạy E2E trên project Supabase staging (không cần Docker, từ 2026-12-07): `E2E_TARGET=staging npx playwright test` (đọc `.env.staging`, tự dừng nếu trùng production; server E2E là bản build, không phải `next dev`).
  **Được** chạy pgTAP trên staging (không cần Docker, từ 2026-12-16): `npm run test:db:staging [file...]` (chỉ chạy file bọc `begin; ... rollback;`, tự dừng nếu không phải staging).
- Ưu tiên test **tự động**, chạy lại được:
  - DB (trigger, hàm, RLS): pgTAP, chạy bằng `npm run test:db`.
  - Logic TypeScript: Vitest, chạy bằng `npm test`.
  - Luồng trên giao diện: Playwright E2E, chạy bằng `npm run test:e2e`, ở viewport mobile (390px) và PC.
  - Khi test E2E, Gemini được mock. Riêng độ chính xác của AI có bộ câu mẫu chạy với key thật, chạy ít thôi vì tốn quota.
- Chỉ test thủ công khi không thể tự động, và ghi lại kịch bản đã làm trong `docs/bugs/test-sessions.md`.

## Bước 1: Kiểm lại bug cũ (làm trước)
1. Đi qua **từng dòng** trong `docs/bugs/old-bugs-recheck.md`.
2. Với mỗi dòng: viết test tự động nếu được, rồi chạy. Ghi `Cách kiểm` và `Kết quả`.
3. Còn lỗi thì tạo mục mới trong `docs/bugs/BUG-LIST.md` (Nguồn: "test cũ vòng N") và điền ID vào cột Kết quả.
4. Ghi buổi test vào `test-sessions.md`, rồi **commit** (`test: recheck old bugs`).

## Bước 2: Tìm bug mới
Đi qua từng tính năng trong `docs/product/features/`, mỗi tính năng kiểm theo checklist:
- **Tiền**: số 0, số âm, số rất lớn, số lẻ; "20k", "1tr2", "2 triệu rưỡi"; sửa hoặc xóa giao dịch cũ; chuyển ví cho chính
  nó; thẻ tín dụng; ví ẩn. Sau mỗi kịch bản, **so số dư thật với số dư kỳ vọng**.
- **Đồng thời**: hai thao tác cùng lúc trên một ví hoặc một khoản nợ; bấm Lưu 2 lần liên tiếp.
- **Lỗi giữa chừng**: mất mạng hoặc API lỗi lúc đang lưu thì dữ liệu ở trạng thái nào; giao diện báo gì.
- **Đăng nhập**: chưa đăng nhập, token hết hạn, truy cập dữ liệu của user khác.
- **Tốc độ ghi chép**: đếm số bước để ghi một khoản chi bằng AI và bằng form. Chỗ nào thừa bước thì ghi bug mức Trung bình.
- **Giao diện**: mobile 360-390px, Dark mode, form báo lỗi rõ ràng.
- **Tài liệu**: hành vi thật có khớp phần "Hiện trạng" và "Spec" của tính năng không.

Ghi mọi bug tìm được vào `BUG-LIST.md`, ghi buổi test vào `test-sessions.md`, rồi **commit** (`docs: log new bugs`).
Xong bước 2 thì viết báo cáo cho người dùng: số bug theo mức, các bug mức Cao, và đề xuất thứ tự sửa.

## Bước 3: Sửa bug
- Sửa theo thứ tự: Cao, rồi Trung bình, rồi Thấp.
- Bug đụng tới tiền, DB, đăng nhập hoặc dữ liệu thật thì làm theo `.claude/rules/decisions-policy.md` (đưa phương án và hỏi trước).
- Mỗi bug: **viết test tái hiện (test đỏ) → sửa → test xanh → chạy toàn bộ test**. Cập nhật trạng thái và hash commit trong `BUG-LIST.md`.
- **Commit** sau mỗi bug, hoặc mỗi nhóm bug nhỏ cùng khu vực (`fix: BUG-XXX <mô tả>`).
- Hết bug mức Cao và Trung bình thì gọi agent `reviewer`, viết báo cáo, rồi tới cổng nghiệm thu.
