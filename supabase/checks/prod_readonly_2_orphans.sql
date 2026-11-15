-- Q15 (2): CHỈ ĐỌC. Ghép khoản trả mồ côi với khoản nợ COMPLETED chưa liên kết; nhóm theo user.
WITH
t AS (SELECT * FROM public.transactions),
debts_nolink AS (SELECT * FROM t WHERE type IN ('DEBT_LENT','DEBT_BORROWED') AND status = 'COMPLETED' AND repaid_by_transaction_id IS NULL),
orphans AS (SELECT r.* FROM t r WHERE r.type = 'DEBT_REPAYMENT'
            AND NOT EXISTS (SELECT 1 FROM t d WHERE d.repaid_by_transaction_id = r.id)),
pairs AS (
  SELECT d.id AS debt_id, o.id AS rep_id
  FROM debts_nolink d JOIN orphans o
    ON o.debt_partner_id = d.debt_partner_id AND o.amount = d.amount AND o.user_id = d.user_id AND o.created_at >= d.created_at
)
SELECT 'p1_debt_nolink' AS chk, jsonb_agg(jsonb_build_object(
    'user', left(d.user_id::text, 8),
    'partner', (SELECT name FROM public.debt_partners p WHERE p.id = d.debt_partner_id),
    'type', d.type, 'amount', d.amount, 'at', to_char(d.created_at, 'MM-DD HH24:MI'), 'desc', d.description,
    'n_candidates', (SELECT count(*) FROM pairs x WHERE x.debt_id = d.id)) ORDER BY d.created_at) AS details
FROM debts_nolink d
UNION ALL
SELECT 'p2_orphans', jsonb_agg(jsonb_build_object(
    'user', left(o.user_id::text, 8),
    'partner', (SELECT name FROM public.debt_partners p WHERE p.id = o.debt_partner_id),
    'amount', o.amount, 'at', to_char(o.created_at, 'MM-DD HH24:MI'), 'desc', o.description,
    'wallet_cc', (SELECT is_credit_card FROM public.wallets w WHERE w.id = o.wallet_id),
    'n_candidates', (SELECT count(*) FROM pairs x WHERE x.rep_id = o.id)) ORDER BY o.created_at)
FROM orphans o
UNION ALL
SELECT 'p3_users', jsonb_agg(jsonb_build_object(
    'user', left(u.id::text, 8), 'created', u.created_at::date, 'last_sign_in', u.last_sign_in_at::date,
    'wallets', (SELECT count(*) FROM public.wallets w WHERE w.user_id = u.id),
    'tx', (SELECT count(*) FROM t WHERE t.user_id = u.id),
    'neg_normal_wallets', (SELECT jsonb_agg(w.name) FROM public.wallets w WHERE w.user_id = u.id AND NOT COALESCE(w.is_credit_card,false) AND w.balance < 0),
    'zero_amount_tx', (SELECT count(*) FROM t WHERE t.user_id = u.id AND t.amount <= 0)) ORDER BY u.created_at)
FROM auth.users u;
