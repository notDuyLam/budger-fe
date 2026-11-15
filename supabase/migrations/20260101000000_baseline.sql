-- BASELINE (tạm): dựng lại từ các file SQL chạy tay trong supabase/legacy/, theo đúng thứ tự đã chạy.
-- Sẽ được thay bằng dump schema production thật khi có quyền truy cập (OPEN-QUESTIONS Q9).

-- ===================== legacy/schema.sql =====================
-- Enable UUID-OSSP extension (optional, usually default in Supabase)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- =========================================================================
-- 1. BẢNG WALLETS (VÍ TÀI CHÍNH)
-- =========================================================================
CREATE TABLE public.wallets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    balance NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Index cho việc tìm kiếm ví theo user
CREATE INDEX idx_wallets_user_id ON public.wallets(user_id);

-- =========================================================================
-- 2. BẢNG CATEGORIES (DANH MỤC THU/CHI)
-- =========================================================================
CREATE TABLE public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE')),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Index cho việc tìm kiếm danh mục theo user
CREATE INDEX idx_categories_user_id ON public.categories(user_id);

-- =========================================================================
-- 3. BẢNG DEBT_PARTNERS (ĐỐI TÁC NỢ)
-- =========================================================================
CREATE TABLE public.debt_partners (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Index cho việc tìm kiếm đối tác nợ theo user
CREATE INDEX idx_debt_partners_user_id ON public.debt_partners(user_id);

-- =========================================================================
-- 4. BẢNG TRANSACTIONS (GIAO DỊCH THU/CHI & NỢ)
-- =========================================================================
CREATE TABLE public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    wallet_id UUID NOT NULL REFERENCES public.wallets(id) ON DELETE CASCADE,
    category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
    debt_partner_id UUID REFERENCES public.debt_partners(id) ON DELETE SET NULL,
    amount NUMERIC(15, 2) NOT NULL CHECK (amount >= 0),
    type TEXT NOT NULL CHECK (type IN ('INCOME', 'EXPENSE', 'TRANSFER', 'DEBT_LENT', 'DEBT_BORROWED', 'DEBT_REPAYMENT')),
    status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'PENDING')),
    due_date TIMESTAMP WITH TIME ZONE,
    description TEXT,
    note TEXT, -- Cột lưu ghi chú phụ
    repaid_by_transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Index giao dịch
CREATE INDEX idx_transactions_user_id ON public.transactions(user_id);
CREATE INDEX idx_transactions_wallet_id ON public.transactions(wallet_id);

-- =========================================================================
-- 5. KÍCH HOẠT ROW LEVEL SECURITY (RLS)
-- =========================================================================
ALTER TABLE public.wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.debt_partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;

-- =========================================================================
-- 6. CHÍNH SÁCH BẢO MẬT RLS (POLICIES)
-- =========================================================================

-- Wallets policies
CREATE POLICY "Users can manage their own wallets" 
    ON public.wallets 
    FOR ALL 
    USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

-- Categories policies
CREATE POLICY "Users can manage their own categories" 
    ON public.categories 
    FOR ALL 
    USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

-- Debt Partners policies
CREATE POLICY "Users can manage their own debt partners" 
    ON public.debt_partners 
    FOR ALL 
    USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

-- Transactions policies
CREATE POLICY "Users can manage their own transactions" 
    ON public.transactions 
    FOR ALL 
    USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

-- =========================================================================
-- 7. TRIGGER TỰ ĐỘNG KHỞI TẠO VÍ & CATEGORIES MẶC ĐỊNH CHO USER MỚI
-- =========================================================================

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
BEGIN
    -- 1. Khởi tạo 1 ví mặc định "Ví tiền mặt"
    INSERT INTO public.wallets (user_id, name, balance)
    VALUES (new.id, 'Ví tiền mặt', 0.00);

    -- 2. Khởi tạo các danh mục thu/chi mặc định
    INSERT INTO public.categories (user_id, name, type)
    VALUES
        -- Chi tiêu (EXPENSE)
        (new.id, 'Ăn uống', 'EXPENSE'),
        (new.id, 'Di chuyển', 'EXPENSE'),
        (new.id, 'Mua sắm', 'EXPENSE'),
        (new.id, 'Giải trí', 'EXPENSE'),
        (new.id, 'Học tập', 'EXPENSE'),
        (new.id, 'Sức khỏe', 'EXPENSE'),
        (new.id, 'Tiền nhà', 'EXPENSE'),
        (new.id, 'Khác', 'EXPENSE'),
        -- Thu nhập (INCOME)
        (new.id, 'Lương', 'INCOME'),
        (new.id, 'Được cho/tặng', 'INCOME'),
        (new.id, 'Đầu tư', 'INCOME'),
        (new.id, 'Khác', 'INCOME');

    RETURN NEW;
END;
$$;

-- Tạo trigger chạy sau khi user mới được tạo trong bảng auth.users
CREATE OR REPLACE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW 
    EXECUTE FUNCTION public.handle_new_user();

-- ===================== legacy/wallet_balance_trigger.sql =====================
-- BƯỚC ĐẦU TIÊN: Đảm bảo bảng transactions có thêm cột 'note' để lưu ghi chú phụ.
-- Bạn có thể chạy câu lệnh này trong Supabase SQL Editor nếu cột 'note' chưa tồn tại:
-- ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS note TEXT;

-- =========================================================================
-- TRIGGER TỰ ĐỘNG CẬP NHẬT SỐ DƯ VÍ KHI THAY ĐỔI GIAO DỊCH
-- =========================================================================

-- 1. Hàm tính toán chênh lệch số dư (delta) của một giao dịch
CREATE OR REPLACE FUNCTION public.get_transaction_delta(
    p_type TEXT,
    p_amount NUMERIC,
    p_debt_partner_id UUID
) RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_pending_type TEXT;
BEGIN
    -- INCOME: Dòng tiền vào (+)
    IF p_type = 'INCOME' THEN
        RETURN p_amount;
    -- EXPENSE: Dòng tiền ra (-)
    ELSIF p_type = 'EXPENSE' THEN
        RETURN -p_amount;
    -- DEBT_BORROWED (Đi vay): Tiền chạy vào ví (+)
    ELSIF p_type = 'DEBT_BORROWED' THEN
        RETURN p_amount;
    -- DEBT_LENT (Cho vay): Tiền chạy ra khỏi ví (-)
    ELSIF p_type = 'DEBT_LENT' THEN
        RETURN -p_amount;
    -- TRANSFER (Chuyển khoản): Giao dịch nguồn làm giảm số dư (-)
    ELSIF p_type = 'TRANSFER' THEN
        RETURN -p_amount;
    -- DEBT_REPAYMENT (Trả nợ):
    ELSIF p_type = 'DEBT_REPAYMENT' THEN
        -- Tìm xem đối tác nợ này có khoản nợ nào đang chờ xử lý (PENDING) không
        IF p_debt_partner_id IS NOT NULL THEN
            SELECT type INTO v_pending_type
            FROM public.transactions
            WHERE debt_partner_id = p_debt_partner_id
              AND status = 'PENDING'
              AND type IN ('DEBT_BORROWED', 'DEBT_LENT')
            ORDER BY created_at DESC
            LIMIT 1;

            -- Nếu trước đó đi vay (DEBT_BORROWED) -> Bây giờ trả nợ là tiền ra (-)
            IF v_pending_type = 'DEBT_BORROWED' THEN
                RETURN -p_amount;
            -- Nếu trước đó cho vay (DEBT_LENT) -> Bây giờ họ trả nợ cho mình là tiền vào (+)
            ELSIF v_pending_type = 'DEBT_LENT' THEN
                RETURN p_amount;
            END IF;
        END IF;
        -- Mặc định nếu không tìm thấy khoản nợ gốc: Coi như trả nợ của mình (tiền ra -)
        RETURN -p_amount;
    ELSE
        RETURN 0;
    END IF;
END;
$$;

-- 2. Hàm trigger xử lý sự thay đổi giao dịch (INSERT, UPDATE, DELETE)
CREATE OR REPLACE FUNCTION public.handle_transaction_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Trường hợp INSERT: Cộng delta vào ví
    IF TG_OP = 'INSERT' THEN
        UPDATE public.wallets
        SET balance = balance + public.get_transaction_delta(NEW.type, NEW.amount, NEW.debt_partner_id),
            updated_at = NOW()
        WHERE id = NEW.wallet_id;
        
    -- Trường hợp UPDATE: Trừ delta cũ và cộng delta mới
    ELSIF TG_OP = 'UPDATE' THEN
        -- Trừ ảnh hưởng của giao dịch cũ từ ví cũ
        UPDATE public.wallets
        SET balance = balance - public.get_transaction_delta(OLD.type, OLD.amount, OLD.debt_partner_id),
            updated_at = NOW()
        WHERE id = OLD.wallet_id;
        
        -- Cộng ảnh hưởng của giao dịch mới vào ví mới (hoặc ví cũ)
        UPDATE public.wallets
        SET balance = balance + public.get_transaction_delta(NEW.type, NEW.amount, NEW.debt_partner_id),
            updated_at = NOW()
        WHERE id = NEW.wallet_id;
        
    -- Trường hợp DELETE: Trừ delta cũ ra khỏi ví
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE public.wallets
        SET balance = balance - public.get_transaction_delta(OLD.type, OLD.amount, OLD.debt_partner_id),
            updated_at = NOW()
        WHERE id = OLD.wallet_id;
    END IF;
    
    RETURN NULL;
END;
$$;

-- 3. Tạo trigger lắng nghe sự thay đổi của bảng transactions
DROP TRIGGER IF EXISTS on_transaction_changed ON public.transactions;

CREATE TRIGGER on_transaction_changed
    AFTER INSERT OR UPDATE OR DELETE ON public.transactions
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_transaction_changes();

-- 4. Hàm trigger để tự động khôi phục status thành 'PENDING' khi mối liên kết bị ngắt
CREATE OR REPLACE FUNCTION public.handle_debt_repayment_reversal()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Nếu repaid_by_transaction_id bị cập nhật từ có giá trị sang NULL (ví dụ khi xóa giao dịch trả nợ)
    IF OLD.repaid_by_transaction_id IS NOT NULL AND NEW.repaid_by_transaction_id IS NULL THEN
        NEW.status := 'PENDING';
    END IF;
    RETURN NEW;
END;
$$;

-- 5. Tạo trigger lắng nghe sự kiện UPDATE của bảng transactions để phát hiện ngắt liên kết
DROP TRIGGER IF EXISTS on_repayment_reversal ON public.transactions;

CREATE TRIGGER on_repayment_reversal
    BEFORE UPDATE ON public.transactions
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_debt_repayment_reversal();

-- ===================== legacy/migration_phase6.sql =====================
-- =========================================================================
-- MIGRATION SCRIPT - PHASE 6
-- Chạy toàn bộ script này trong Supabase SQL Editor để cập nhật DB.
-- =========================================================================

-- 1. Cập nhật bảng public.wallets
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS is_credit_card BOOLEAN DEFAULT FALSE;
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN DEFAULT FALSE;
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS color TEXT DEFAULT NULL;
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS icon TEXT DEFAULT NULL;

-- 2. Cập nhật bảng public.categories
ALTER TABLE public.categories ADD COLUMN IF NOT EXISTS icon TEXT DEFAULT NULL;

-- 3. Cập nhật bảng public.transactions
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS to_wallet_id UUID REFERENCES public.wallets(id) ON DELETE SET NULL;

-- 4. Cập nhật Hàm Trigger xử lý thay đổi giao dịch (đồng bộ số dư hai ví khi TRANSFER)
CREATE OR REPLACE FUNCTION public.handle_transaction_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Trường hợp INSERT: Cộng delta vào ví nguồn
    IF TG_OP = 'INSERT' THEN
        UPDATE public.wallets
        SET balance = balance + public.get_transaction_delta(NEW.type, NEW.amount, NEW.debt_partner_id),
            updated_at = NOW()
        WHERE id = NEW.wallet_id;
        
        -- Nếu là TRANSFER và có ví đích, cộng tiền vào ví đích
        IF NEW.type = 'TRANSFER' AND NEW.to_wallet_id IS NOT NULL THEN
            UPDATE public.wallets
            SET balance = balance + NEW.amount,
                updated_at = NOW()
            WHERE id = NEW.to_wallet_id;
        END IF;
        
    -- Trường hợp UPDATE: Trừ delta cũ ra khỏi ví cũ và cộng delta mới vào ví mới
    ELSIF TG_OP = 'UPDATE' THEN
        -- Trừ ảnh hưởng cũ từ ví cũ
        UPDATE public.wallets
        SET balance = balance - public.get_transaction_delta(OLD.type, OLD.amount, OLD.debt_partner_id),
            updated_at = NOW()
        WHERE id = OLD.wallet_id;
        
        IF OLD.type = 'TRANSFER' AND OLD.to_wallet_id IS NOT NULL THEN
            UPDATE public.wallets
            SET balance = balance - OLD.amount,
                updated_at = NOW()
            WHERE id = OLD.to_wallet_id;
        END IF;
        
        -- Cộng ảnh hưởng mới vào ví mới
        UPDATE public.wallets
        SET balance = balance + public.get_transaction_delta(NEW.type, NEW.amount, NEW.debt_partner_id),
            updated_at = NOW()
        WHERE id = NEW.wallet_id;
        
        IF NEW.type = 'TRANSFER' AND NEW.to_wallet_id IS NOT NULL THEN
            UPDATE public.wallets
            SET balance = balance + NEW.amount,
                updated_at = NOW()
            WHERE id = NEW.to_wallet_id;
        END IF;
        
    -- Trường hợp DELETE: Trừ delta cũ ra khỏi ví nguồn
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE public.wallets
        SET balance = balance - public.get_transaction_delta(OLD.type, OLD.amount, OLD.debt_partner_id),
            updated_at = NOW()
        WHERE id = OLD.wallet_id;
        
        IF OLD.type = 'TRANSFER' AND OLD.to_wallet_id IS NOT NULL THEN
            UPDATE public.wallets
            SET balance = balance - OLD.amount,
                updated_at = NOW()
            WHERE id = OLD.to_wallet_id;
        END IF;
    END IF;
    
    RETURN NULL;
END;
$$;

-- Tái tạo trigger lắng nghe thay đổi của transactions
DROP TRIGGER IF EXISTS on_transaction_changed ON public.transactions;
CREATE TRIGGER on_transaction_changed
    AFTER INSERT OR UPDATE OR DELETE ON public.transactions
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_transaction_changes();

-- 5. Tạo bảng lưu trữ tin nhắn lịch sử AI Chat
CREATE TABLE IF NOT EXISTS public.chat_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    sender TEXT NOT NULL CHECK (sender IN ('user', 'ai')),
    text TEXT NOT NULL,
    confirmation_card JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Index tìm kiếm chat messages theo user
CREATE INDEX IF NOT EXISTS idx_chat_messages_user_id ON public.chat_messages(user_id);

-- Kích hoạt Row Level Security (RLS) cho chat_messages
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

-- Tạo chính sách bảo mật RLS cho chat_messages
DROP POLICY IF EXISTS "Users can manage their own chat messages" ON public.chat_messages;
CREATE POLICY "Users can manage their own chat messages" 
    ON public.chat_messages 
    FOR ALL 
    USING (auth.uid() = user_id) 
    WITH CHECK (auth.uid() = user_id);

-- ===================== legacy/migration_phase7_balance_history.sql =====================
-- =========================================================================
-- MIGRATION SCRIPT - PHASE 7: BALANCE HISTORY
-- Chạy toàn bộ script này trong Supabase SQL Editor để cập nhật DB.
-- =========================================================================

-- 1. Thêm cột lưu trữ số dư lịch sử vào bảng transactions
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS wallet_balance_after NUMERIC(15, 2);
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS to_wallet_balance_after NUMERIC(15, 2);

-- 2. Hàm recalculate_wallet_balances để tính toán lại lịch sử số dư cho một ví
CREATE OR REPLACE FUNCTION public.recalculate_wallet_balances(p_wallet_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_balance NUMERIC;
    v_delta NUMERIC;
    v_pending_type TEXT;
    r_tx RECORD;
BEGIN
    -- Lấy số dư hiện tại của ví
    SELECT balance INTO v_balance
    FROM public.wallets
    WHERE id = p_wallet_id;
    
    -- Duyệt qua toàn bộ các giao dịch ảnh hưởng tới ví này từ mới nhất đến cũ nhất
    FOR r_tx IN 
        SELECT id, type, amount, wallet_id, to_wallet_id, debt_partner_id
        FROM public.transactions
        WHERE wallet_id = p_wallet_id OR (type = 'TRANSFER' AND to_wallet_id = p_wallet_id)
        ORDER BY created_at DESC, id DESC
    LOOP
        v_delta := 0;
        IF r_tx.wallet_id = p_wallet_id THEN
            IF r_tx.type = 'INCOME' OR r_tx.type = 'DEBT_BORROWED' THEN
                v_delta := r_tx.amount;
            ELSIF r_tx.type = 'EXPENSE' OR r_tx.type = 'DEBT_LENT' OR r_tx.type = 'TRANSFER' THEN
                v_delta := -r_tx.amount;
            ELSIF r_tx.type = 'DEBT_REPAYMENT' THEN
                v_pending_type := NULL;
                SELECT type INTO v_pending_type
                FROM public.transactions
                WHERE repaid_by_transaction_id = r_tx.id
                LIMIT 1;
                
                IF v_pending_type IS NULL AND r_tx.debt_partner_id IS NOT NULL THEN
                    SELECT type INTO v_pending_type
                    FROM public.transactions
                    WHERE debt_partner_id = r_tx.debt_partner_id
                      AND type IN ('DEBT_BORROWED', 'DEBT_LENT')
                      AND status = 'PENDING'
                    ORDER BY created_at DESC
                    LIMIT 1;
                END IF;
                
                IF v_pending_type = 'DEBT_BORROWED' THEN
                    v_delta := -r_tx.amount;
                ELSIF v_pending_type = 'DEBT_LENT' THEN
                    v_delta := r_tx.amount;
                ELSE
                    v_delta := -r_tx.amount;
                END IF;
            END IF;
            
            UPDATE public.transactions
            SET wallet_balance_after = v_balance
            WHERE id = r_tx.id;
            
        ELSIF r_tx.type = 'TRANSFER' AND r_tx.to_wallet_id = p_wallet_id THEN
            v_delta := r_tx.amount;
            
            UPDATE public.transactions
            SET to_wallet_balance_after = v_balance
            WHERE id = r_tx.id;
        END IF;
        
        -- Trừ delta để quay lại số dư trước giao dịch
        v_balance := v_balance - v_delta;
    END LOOP;
END;
$$;

-- 3. Hàm trigger handle_transaction_changes_after để cập nhật số dư ví và tính toán lịch sử
CREATE OR REPLACE FUNCTION public.handle_transaction_changes_after()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    -- Tránh vòng lặp vô hạn khi hàm recalculate_wallet_balances thực hiện UPDATE trên transactions
    IF pg_trigger_depth() > 1 THEN
        RETURN NULL;
    END IF;

    -- A. CẬP NHẬT SỐ DƯ VÍ TRONG BẢNG WALLETS (Giữ nguyên logic trigger cũ)
    IF TG_OP = 'INSERT' THEN
        UPDATE public.wallets
        SET balance = balance + public.get_transaction_delta(NEW.type, NEW.amount, NEW.debt_partner_id),
            updated_at = NOW()
        WHERE id = NEW.wallet_id;
        
        IF NEW.type = 'TRANSFER' AND NEW.to_wallet_id IS NOT NULL THEN
            UPDATE public.wallets
            SET balance = balance + NEW.amount,
                updated_at = NOW()
            WHERE id = NEW.to_wallet_id;
        END IF;
        
    ELSIF TG_OP = 'UPDATE' THEN
        UPDATE public.wallets
        SET balance = balance - public.get_transaction_delta(OLD.type, OLD.amount, OLD.debt_partner_id),
            updated_at = NOW()
        WHERE id = OLD.wallet_id;
        
        IF OLD.type = 'TRANSFER' AND OLD.to_wallet_id IS NOT NULL THEN
            UPDATE public.wallets
            SET balance = balance - OLD.amount,
                updated_at = NOW()
            WHERE id = OLD.to_wallet_id;
        END IF;
        
        UPDATE public.wallets
        SET balance = balance + public.get_transaction_delta(NEW.type, NEW.amount, NEW.debt_partner_id),
            updated_at = NOW()
        WHERE id = NEW.wallet_id;
        
        IF NEW.type = 'TRANSFER' AND NEW.to_wallet_id IS NOT NULL THEN
            UPDATE public.wallets
            SET balance = balance + NEW.amount,
                updated_at = NOW()
            WHERE id = NEW.to_wallet_id;
        END IF;
        
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE public.wallets
        SET balance = balance - public.get_transaction_delta(OLD.type, OLD.amount, OLD.debt_partner_id),
            updated_at = NOW()
        WHERE id = OLD.wallet_id;
        
        IF OLD.type = 'TRANSFER' AND OLD.to_wallet_id IS NOT NULL THEN
            UPDATE public.wallets
            SET balance = balance - OLD.amount,
                updated_at = NOW()
            WHERE id = OLD.to_wallet_id;
        END IF;
    END IF;

    -- B. TÍNH TOÁN LẠI LỊCH SỬ SỐ DƯ
    IF TG_OP = 'INSERT' THEN
        PERFORM public.recalculate_wallet_balances(NEW.wallet_id);
        IF NEW.type = 'TRANSFER' AND NEW.to_wallet_id IS NOT NULL THEN
            PERFORM public.recalculate_wallet_balances(NEW.to_wallet_id);
        END IF;
    ELSIF TG_OP = 'UPDATE' THEN
        PERFORM public.recalculate_wallet_balances(NEW.wallet_id);
        IF NEW.wallet_id <> OLD.wallet_id THEN
            PERFORM public.recalculate_wallet_balances(OLD.wallet_id);
        END IF;
        
        IF NEW.type = 'TRANSFER' AND NEW.to_wallet_id IS NOT NULL THEN
            PERFORM public.recalculate_wallet_balances(NEW.to_wallet_id);
        END IF;
        IF OLD.type = 'TRANSFER' AND OLD.to_wallet_id IS NOT NULL AND OLD.to_wallet_id <> COALESCE(NEW.to_wallet_id, '00000000-0000-0000-0000-000000000000'::UUID) THEN
            PERFORM public.recalculate_wallet_balances(OLD.to_wallet_id);
        END IF;
    ELSIF TG_OP = 'DELETE' THEN
        PERFORM public.recalculate_wallet_balances(OLD.wallet_id);
        IF OLD.type = 'TRANSFER' AND OLD.to_wallet_id IS NOT NULL THEN
            PERFORM public.recalculate_wallet_balances(OLD.to_wallet_id);
        END IF;
    END IF;

    RETURN NULL;
END;
$$;

-- 4. Thay thế trigger cũ bằng trigger mới
DROP TRIGGER IF EXISTS on_transaction_changed ON public.transactions;
CREATE TRIGGER on_transaction_changed
    AFTER INSERT OR UPDATE OR DELETE ON public.transactions
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_transaction_changes_after();

-- 5. Chạy cập nhật lần đầu tiên cho toàn bộ các ví đang có
DO $$
DECLARE
    r_wallet RECORD;
BEGIN
    FOR r_wallet IN SELECT id FROM public.wallets LOOP
        PERFORM public.recalculate_wallet_balances(r_wallet.id);
    END LOOP;
END $$;

-- ===================== cột có trên production nhưng không có trong file nào =====================
ALTER TABLE public.wallets ADD COLUMN IF NOT EXISTS is_balance_masked BOOLEAN DEFAULT FALSE;
