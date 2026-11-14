# Bugs: cách ghi và theo dõi lỗi

Quy trình đầy đủ của giai đoạn tìm và sửa bug nằm ở `.claude/rules/bug-hunt.md`. File này chỉ quy định **cách ghi**.

## Các file
| File | Dùng để |
|---|---|
| `BUG-LIST.md` | **Danh sách bug chính**: mọi bug đã biết, mỗi bug một ID, gồm bảng tổng hợp và chi tiết |
| `old-bugs-recheck.md` | Danh sách kiểm lại toàn bộ bug và yêu cầu cũ (4 vòng test trước, xem `docs/archive/`). Làm **trước** khi tìm bug mới |
| `test-sessions.md` | Nhật ký từng buổi test: test gì, bằng cách nào, kết quả ra sao, tìm ra bug nào |

## Mức nghiêm trọng
| Mức | Khi nào |
|---|---|
| **Cao** | Sai số tiền hoặc số dư; mất, lộ hoặc hỏng dữ liệu; không dùng được một tính năng chính (ghi giao dịch, AI, nợ) |
| **Trung bình** | Tính năng chạy sai hoặc thiếu nhưng có cách khác để làm; gây tốn thời gian ghi chép; lỗi chỉ xảy ra trong tình huống ít gặp |
| **Thấp** | Lỗi hiển thị, chữ sai, chậm nhẹ, không ảnh hưởng dữ liệu |

## Trạng thái
`Mới` → `Đã xác nhận` (tái hiện được) → `Đang sửa` → `Đã sửa` (có commit và test) → `Đóng` (đã kiểm lại)
Ngoài ra có: `Không sửa` (ghi lý do) và `Trùng` (ghi ID của bug gốc).

## Mẫu ghi một bug (trong `BUG-LIST.md`)
```
### BUG-XXX: <tiêu đề ngắn>
- Mức: Cao | Trung bình | Thấp      - Trạng thái: Mới
- Khu vực: <tính năng / màn hình>     - Nguồn: test cũ vòng N | tìm mới | reviewer | người dùng
- Các bước tái hiện: 1. … 2. … 3. …
- Mong đợi: …
- Thực tế: …
- Bằng chứng: <tên test tự động | ảnh chụp | log>
- Sửa ở commit: <hash> (điền khi sửa xong)
```
Thêm một dòng tương ứng vào bảng tổng hợp ở đầu `BUG-LIST.md`. ID tăng dần, không dùng lại ID cũ.
