-- Ví sinh lời (ví dụ ví sinh lời ZaloPay): số dư tự tăng mà không có giao dịch, nên app nhắc cập nhật số dư sau 30 ngày.
-- Ngày cập nhật gần nhất KHÔNG lưu cột riêng: lấy từ giao dịch ADJUSTMENT (hoặc giao dịch đồng bộ ngân hàng) mới nhất của ví.
-- Người dùng duyệt 2026-12-07.
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS is_interest_bearing BOOLEAN NOT NULL DEFAULT FALSE;

-- Bảng wallets chỉ cấp quyền ghi theo cột (money_logic mục 8): thêm cột mới vào danh sách.
GRANT INSERT (is_interest_bearing) ON public.wallets TO authenticated;
GRANT UPDATE (is_interest_bearing) ON public.wallets TO authenticated;
