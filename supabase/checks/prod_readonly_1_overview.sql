-- Q15: CHỈ ĐỌC. Một câu SELECT duy nhất, không ghi, không gọi hàm có ghi.
WITH
t AS (SELECT * FROM public.transactions),
debts AS (SELECT * FROM t WHERE type IN ('DEBT_LENT','DEBT_BORROWED')),
reps AS (SELECT * FROM t WHERE type = 'DEBT_REPAYMENT'),
linked AS (
  SELECT d.id AS debt_id, d.type AS debt_type, d.amount AS debt_amount, d.status AS debt_status,
         r.id AS rep_id, r.amount AS rep_amount, r.wallet_id AS rep_wallet
  FROM debts d JOIN reps r ON r.id = d.repaid_by_transaction_id
),
orphans AS (SELECT r.* FROM reps r WHERE NOT EXISTS (SELECT 1 FROM debts d WHERE d.repaid_by_transaction_id = r.id)),
delta AS (
  SELECT wallet_id AS w,
    CASE
      WHEN type IN ('INCOME','DEBT_BORROWED') THEN amount
      WHEN type IN ('EXPENSE','DEBT_LENT','TRANSFER') THEN -amount
      WHEN type = 'DEBT_REPAYMENT' THEN
        CASE (SELECT l.debt_type FROM linked l WHERE l.rep_id = t.id LIMIT 1)
          WHEN 'DEBT_LENT' THEN amount WHEN 'DEBT_BORROWED' THEN -amount ELSE NULL END
      ELSE 0 END AS d,
    (type = 'DEBT_REPAYMENT' AND NOT EXISTS (SELECT 1 FROM linked l WHERE l.rep_id = t.id)) AS is_orphan,
    amount
  FROM t
  UNION ALL
  SELECT to_wallet_id, amount, false, amount FROM t WHERE type = 'TRANSFER' AND to_wallet_id IS NOT NULL
),
wsum AS (
  SELECT w.id, w.name, w.balance, COALESCE(w.is_credit_card,false) AS cc, COALESCE(w.is_hidden,false) AS hidden,
         COALESCE(SUM(dl.d) FILTER (WHERE NOT dl.is_orphan),0) AS tx_sum,
         COALESCE(SUM(dl.amount) FILTER (WHERE dl.is_orphan),0) AS orphan_amount
  FROM public.wallets w LEFT JOIN delta dl ON dl.w = w.id
  GROUP BY w.id
)
SELECT 'c01_counts' AS chk, NULL::bigint AS n, (SELECT jsonb_build_object(
    'users', (SELECT count(DISTINCT user_id) FROM public.wallets),
    'wallets', (SELECT count(*) FROM public.wallets),
    'partners', (SELECT count(*) FROM public.debt_partners),
    'tx_by_type_status', (SELECT jsonb_object_agg(k, c) FROM (SELECT type||'/'||status AS k, count(*) AS c FROM t GROUP BY 1) x),
    'columns_has_source', (SELECT count(*) FROM information_schema.columns WHERE table_schema='public' AND table_name='transactions' AND column_name='source')
  )) AS details
UNION ALL
SELECT 'c02_orphan_repayments', count(*), jsonb_agg(jsonb_build_object('amount',amount,'date',created_at::date,'desc',description,
         'partner',(SELECT name FROM public.debt_partners p WHERE p.id = o.debt_partner_id))) FROM orphans o
UNION ALL
SELECT 'c03_debt_completed_no_link', count(*), jsonb_agg(jsonb_build_object('type',type,'amount',amount,'date',created_at::date,'desc',description))
  FROM debts WHERE status = 'COMPLETED' AND repaid_by_transaction_id IS NULL
UNION ALL
SELECT 'c04_linked_rep_less_than_debt', count(*), jsonb_agg(jsonb_build_object('debt_type',debt_type,'debt',debt_amount,'repaid',rep_amount,'status',debt_status))
  FROM linked WHERE rep_amount < debt_amount
UNION ALL
SELECT 'c05_linked_rep_more_than_debt', count(*), jsonb_agg(jsonb_build_object('debt_type',debt_type,'debt',debt_amount,'repaid',rep_amount,'status',debt_status))
  FROM linked WHERE rep_amount > debt_amount
UNION ALL
SELECT 'c06_pending_but_linked', count(*), NULL FROM linked WHERE debt_status = 'PENDING'
UNION ALL
SELECT 'c07_rep_linked_by_many_debts', count(*), NULL FROM (SELECT rep_id FROM linked GROUP BY rep_id HAVING count(*) > 1) x
UNION ALL
SELECT 'c08_normal_wallet_negative_now', count(*), jsonb_agg(jsonb_build_object('wallet',name,'balance',balance,'hidden',hidden))
  FROM wsum WHERE NOT cc AND balance < 0
UNION ALL
SELECT 'c09_amount_le_zero', count(*), jsonb_agg(jsonb_build_object('type',type,'amount',amount,'date',created_at::date,'desc',description))
  FROM t WHERE amount <= 0
UNION ALL
SELECT 'c10_bad_transfer', count(*), NULL FROM t WHERE type = 'TRANSFER' AND (to_wallet_id IS NULL OR to_wallet_id = wallet_id)
UNION ALL
SELECT 'c11_wallet_gap_balance_vs_tx', count(*) FILTER (WHERE balance <> tx_sum),
  jsonb_agg(jsonb_build_object('wallet',name,'cc',cc,'balance',balance,'tx_sum_linked_only',tx_sum,'orphan_rep_amount',orphan_amount,'gap',balance - tx_sum))
  FROM wsum
UNION ALL
SELECT 'c12_normal_wallet_negative_in_history', count(*), NULL
  FROM t JOIN wsum w ON w.id = t.wallet_id WHERE NOT w.cc AND t.wallet_balance_after < 0
UNION ALL
SELECT 'c13_rep_without_partner', count(*), NULL FROM reps WHERE debt_partner_id IS NULL
UNION ALL
SELECT 'c14_duplicate_partner_names', count(*), jsonb_agg(n) FROM (SELECT lower(trim(name)) AS n FROM public.debt_partners GROUP BY user_id, lower(trim(name)) HAVING count(*) > 1) x
UNION ALL
SELECT 'c15_partner_has_both_directions_pending', count(*), NULL FROM (
  SELECT debt_partner_id FROM debts WHERE status = 'PENDING' GROUP BY debt_partner_id HAVING count(DISTINCT type) > 1) x
UNION ALL
SELECT 'c16_last_balance_after_mismatch', count(*), NULL FROM wsum w
  WHERE EXISTS (SELECT 1 FROM t WHERE t.wallet_id = w.id)
    AND (SELECT t.wallet_balance_after FROM t WHERE t.wallet_id = w.id ORDER BY created_at DESC, id DESC LIMIT 1) IS DISTINCT FROM w.balance;
