# BACKLOG: việc hoãn lại và tính năng chờ

> Bug hiện có nằm ở `docs/bugs/BUG-LIST.md`. Việc trong phạm vi đại tu nằm ở `docs/history/roadmap.md`.
> File này chỉ giữ những việc **đã biết nhưng chưa làm trong giai đoạn hiện tại**.

## Hoãn theo tính năng đồng bộ ngân hàng
> **Đang làm từ 2026-12-08** (roadmap S0-S4). D1, D2 → S1; D3, D4, D7 → S0/S2; D5 → S3; D6 → S1 (thu mẫu thật).
| # | Việc | Mức | Hướng đã duyệt |
|---|---|---|---|
| D1 | `/api/unparsed` và các server action templates dùng service role, không kiểm tra đăng nhập, nhận `userId` từ client | Cao | Q2 = A |
| D2 | Thêm `user_id` và RLS cho `raw_notifications`, `parser_templates` | Cao | Q2 = A |
| D3 | Mẫu bóc tách chỉ định ví; không đoán, không lấy ví đầu tiên | Cao | Q6 = A |
| D4 | Chống trùng bằng mã giao dịch hoặc số dư trong thông báo, thay cho cách theo phút | Trung bình | Q6 = A |
| D5 | Cảnh báo khi giao dịch đồng bộ làm ví thường âm (DB đã cho phép từ M2) | Trung bình | Q5 = A |
| D6 | Thu thập mẫu thông báo thật; mô tả app chuyển tiếp trên điện thoại; (Đã biết 2026-11-15: edge function `notify` **chưa** deploy; 3 migration của tính năng này **chưa** chạy trên production) | | Cần anh cung cấp |
| D7 | Lấy lại code từ nhánh `bank-sync-wip` (đổi tên 3 migration, gọi `save_transaction`). Hướng dẫn: `reference/bank-sync-wip.md` | | Q12 = A |

## Nợ kỹ thuật
| # | Việc | Mức |
|---|---|---|
| K1 | Tách các page quá lớn (transactions khoảng 2.170 dòng, dashboard khoảng 1.100 dòng). Chỉ tách phần nào bị đụng tới khi đại tu | Thấp |
| K2 | Xóa hẳn cột `repaid_by_transaction_id` sau khi cấu trúc mới chạy ổn | Thấp |
| K3 | Dọn 58 lỗi lint có từ trước (63 trước khi cất code đồng bộ ngân hàng) (chủ yếu là kiểu `any` trong các page lớn). Quy định tạm: không được tăng thêm lỗi, file mới phải sạch lint | Thấp |
| K4 | Nâng Supabase CLI lên bản 3.x (hiện ghim 2.119.0, trùng bản trong `supabase/.temp`) | Thấp |

## Tính năng chờ (không khẩn cấp)
| # | Tính năng | Ghi chú |
|---|---|---|
| F1 | **Ngân sách theo danh mục + cảnh báo vượt chi** | Mỗi ngày quét chi tiêu tháng hiện tại so với hạn mức. Nguồn: test vòng 1 và 2 |
| F2 | Một câu chat tạo nhiều giao dịch | Ví dụ "ăn sáng 30k, cà phê 25k" |
| F3 | Chọn ngày giao dịch khác ngày tạo (ghi tay và AI) | Ví dụ "hôm qua ăn tối 150k" |
| F4 | Ví mặc định cho AI khi câu chat không nói ví | Liên quan BUG-001 |

## Sau đợt sửa bug 2026-12-07 (reviewer)
| # | Việc | Mức | Ghi chú |
|---|---|---|---|
| R4 | Nút "Số dư vẫn đúng" cho ví sinh lời: tắt nhãn nhắc mà không cần đổi số dư | Thấp | Cần duyệt: thêm cột ngày kiểm hoặc ghi một dòng ADJUSTMENT 0đ (đổi DB) |
| R7 | Bật cờ "Earns Interest" ngay lúc tạo ví | Thấp | Cần thêm tham số cho hàm `create_wallet` (đổi DB) |

