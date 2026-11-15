# Tài liệu Budger: mục lục

Bắt đầu từ `../CLAUDE.md` (quy tắc làm việc). File này chỉ để tìm đúng tài liệu.

## Điều phối (đọc thường xuyên)
| File | Dùng để | Ai sửa |
|---|---|---|
| `../.claude/STATUS.md` | **Đang làm gì, bước tiếp theo** (TODO / IN PROGRESS / DONE). Đọc đầu tiên sau CLAUDE.md | Agent, cập nhật cùng commit với việc đổi trạng thái |
| `ARCHITECTURE.md` | Các quyết định lớn **đã chốt** (stack, data model, auth, luồng dữ liệu, triển khai) | Chỉ khi người dùng đồng ý |
| `DECISIONS.md` | Nhật ký quyết định nhỏ do agent tự đưa ra | Agent |
| `OPEN-QUESTIONS.md` | Câu hỏi đang chờ người dùng trả lời | Agent ghi, người dùng trả lời |
| `BACKLOG.md` | Việc hoãn lại (đồng bộ ngân hàng), nợ kỹ thuật, tính năng chờ | Agent |

## Bug
| File | Dùng để |
|---|---|
| `bugs/README.md` | Cách ghi bug: mức nghiêm trọng, trạng thái, mẫu |
| `bugs/BUG-LIST.md` | Danh sách bug |
| `bugs/old-bugs-recheck.md` | Danh sách kiểm lại bug và yêu cầu cũ, làm trước khi tìm bug mới |
| `bugs/test-sessions.md` | Nhật ký các buổi test |

Quy trình tìm và sửa bug: `../.claude/rules/bug-hunt.md`.

## Sản phẩm
| File | Nội dung |
|---|---|
| `product/overview.md` | Vấn đề cần giải quyết, người dùng, mức rủi ro, những điều không muốn, tình huống sử dụng |
| `product/features/dashboard-wallets.md` | Dashboard, ví, thẻ tín dụng, ví ẩn |
| `product/features/transactions.md` | Các loại giao dịch, ghi tay, lịch sử, bộ lọc |
| `product/features/ai-assistant.md` | Chat AI tạo giao dịch, lịch sử chat, gợi ý icon |
| `product/features/debts.md` | Cho vay, đi vay, trả nợ |
| `product/features/categories.md` | Danh mục thu chi |
| `product/features/analytics.md` | Báo cáo, biểu đồ |
| `product/features/bank-notification-sync.md` | Đồng bộ thông báo ngân hàng, mẫu bóc tách |
| `product/features/auth-account.md` | Đăng nhập, tài khoản, bảo vệ route |

Mỗi file tính năng có 3 phần: **Hiện trạng**, **Spec** (4 phần: input / output / ràng buộc / điều không được làm),
và **Vấn đề đã biết**.

## Tra cứu kỹ thuật
| File | Nội dung |
|---|---|
| `reference/database.md` | Bảng, cột, trigger, RLS, danh sách file SQL |
| `reference/deployment.md` | Biến môi trường, quy trình deploy, checklist production |
| `reference/bank-sync-wip.md` | Code đồng bộ ngân hàng đang cất ở nhánh `bank-sync-wip`: có gì, cách lấy lại |
| `reference/production-data-check.md` | Kết quả kiểm dữ liệu production (chỉ đọc) và cách chạy lại |
| `reference/ai-samples.md` | Bộ câu mẫu kiểm độ chính xác AI, cách chạy tiết kiệm quota |

## Lịch sử
| File | Nội dung |
|---|---|
| `history/changelog.md` | Các giai đoạn và vòng test đã qua, báo cáo mốc |
| `history/roadmap.md` | Các mốc của đợt đại tu |
| `archive/` | Bản gốc tài liệu cũ, chỉ để tra cứu |
