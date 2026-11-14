# Quy tắc ra quyết định

## 1. Việc PHẢI hỏi người dùng
Chỉ hỏi với việc **khó đảo ngược**:
- Database và data model: thêm, xóa hoặc đổi bảng, cột, ràng buộc, trigger, migration.
- Đăng nhập và phân quyền: auth, RLS, ai được xem hay sửa dữ liệu nào, endpoint nào cần đăng nhập.
- Mọi thứ liên quan đến **tiền**: cách tính số dư, nợ, chuyển khoản, đồng bộ từ ngân hàng, cách AI ra số tiền.
- Dữ liệu người dùng: thu thập, lưu, gửi ra dịch vụ ngoài (ví dụ gửi gì lên Gemini).
- Xóa hoặc sửa **dữ liệu thật** (production), kể cả chạy script "dọn dẹp".

Không chắc một việc dễ hay khó đảo ngược thì **hỏi**.

## 2. Việc được TỰ QUYẾT
Mọi thứ còn lại: cấu trúc code, tên biến, thư viện UI nhỏ, giao diện, refactor không đổi hành vi, cách viết test…
Mỗi quyết định ghi một dòng vào `docs/DECISIONS.md`: `ngày | quyết định | lý do`.

## 3. Cách hỏi
- Không hỏi mở kiểu "anh muốn làm thế nào?".
- Luôn đưa **2-3 lựa chọn** và nói rõ lựa chọn nào agent **đề xuất**.
- Nêu đánh đổi bằng ngôn ngữ dễ hiểu, kèm **ví dụ cụ thể**.
  Ví dụ: "Nếu chọn A, khi anh sửa số dư ví trực tiếp thì lịch sử số dư của các giao dịch cũ sẽ bị lệch."
- Viết sao cho người dùng chỉ cần trả lời "ok" (đồng ý đề xuất) hoặc "chọn B".

## 4. Khi bị chặn giữa chừng
1. Chọn phương án **an toàn nhất, dễ đảo ngược nhất** để dùng tạm.
2. Ghi vào `docs/OPEN-QUESTIONS.md`: câu hỏi, đề xuất, mặc định đang tạm dùng, phần việc bị ảnh hưởng.
3. Làm tiếp các phần không phụ thuộc vào câu trả lời.

## 5. Khi nào dừng hẳn và chờ
Chỉ dừng khi:
- Mọi việc còn lại đều phụ thuộc vào câu trả lời đó, hoặc
- Việc sắp làm **không thể hoàn tác**: xóa dữ liệu, chi tiền, đổi một quyết định đã chốt trong `docs/ARCHITECTURE.md`.

## 6. ARCHITECTURE.md là bất khả xâm phạm
Quyết định đã chốt trong `docs/ARCHITECTURE.md` không được tự đổi.
Muốn đổi thì viết đề xuất (lý do, các lựa chọn, đánh đổi) và chờ người dùng đồng ý.
