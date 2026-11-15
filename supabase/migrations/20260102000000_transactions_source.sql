-- Cột nguồn của giao dịch: 'manual' (ghi tay hoặc AI) hay 'notification' (đồng bộ ngân hàng).
-- Đã có trên production (từ migration đồng bộ ngân hàng chưa commit). Tách ra đây để logic tiền ở M2
-- (cho phép giao dịch đồng bộ được âm, Q5) không phụ thuộc vào file chưa commit. IF NOT EXISTS nên chạy lại an toàn.
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'manual';
