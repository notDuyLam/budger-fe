"use client";

// Q40: thẻ "Ngân hàng đã ghi N khoản" ở đầu Dashboard. Không chặn màn hình; khoản chưa có danh mục chọn ngay tại chỗ;
// bấm Done thì đánh dấu đã xem (Q41: lưu trong DB, xem trên máy này thì máy khác không hiện lại).
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Landmark, CheckCircle2, AlertTriangle } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { updateTransactionDetails, describeMoneyError } from "@/lib/money";
import { bankBalanceAlert, markSyncReviewed, type BankReading } from "@/lib/bank-sync";
import { customToast } from "@/components/ui/custom-toast";
import { Select } from "@/components/ui/select";

interface Tx {
  id: string;
  type: "INCOME" | "EXPENSE" | string;
  amount: number;
  wallet_id: string;
  to_wallet_id: string | null;
  category_id: string | null;
  description: string | null;
  note: string | null;
  created_at: string;
  wallets: { name: string } | null;
}
interface Item { status: "created" | "matched"; tx: Tx }
interface Category { id: string; name: string; type: string }

const fmt = (n: number) => `${Math.round(n).toLocaleString("en-US")} ₫`;

interface WalletLite { id: string; name: string; balance: number; is_credit_card?: boolean; is_hidden?: boolean; is_balance_masked?: boolean }
type Alert = NonNullable<ReturnType<typeof bankBalanceAlert>> & { wallet_id: string };

export default function SyncSummaryCard<W extends WalletLite>({ onChanged, wallets, onFixBalance }: {
  onChanged?: () => void;
  wallets: W[];
  onFixBalance?: (wallet: W, suggestedBalance: number) => void;
}) {
  const [items, setItems] = useState<Item[]>([]);
  const [unreadable, setUnreadable] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [warned, setWarned] = useState(false);
  // S3: lệch số dư ngân hàng (Q33) và ví thường bị âm sau khi đồng bộ ghi tiền (Q5)
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [negativeIds, setNegativeIds] = useState<string[]>([]);

  // Lần tải cũ về sau (vd vừa đổi danh mục rồi bấm Done) không được ghi đè trạng thái mới hơn.
  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    // Ví thường không thể âm khi ghi tay (DB chặn): ví thường đang âm mà có đồng bộ là do ngân hàng ghi khoản Budger thiếu.
    const negIds = wallets.filter((w) => !w.is_credit_card && Number(w.balance) < 0).map((w) => w.id);
    const [{ data: raws }, { count }, { data: cats }, { data: negSynced }, perWallet] = await Promise.all([
      supabase.from("raw_notifications").select("status, transaction_id")
        .in("status", ["created", "matched"]).is("reviewed_at", null).not("transaction_id", "is", null)
        .order("received_at", { ascending: false }).limit(50),
      supabase.from("raw_notifications").select("id", { count: "exact", head: true }).in("status", ["pending", "unparsed"]),
      supabase.from("categories").select("id, name, type").order("name"),
      negIds.length
        ? supabase.from("raw_notifications").select("wallet_id").in("status", ["created", "matched"]).in("wallet_id", negIds).limit(100)
        : Promise.resolve({ data: [] as { wallet_id: string }[] }),
      // Mỗi ví: lần đọc số dư ngân hàng gần nhất và giao dịch mới nhất (reviewer S3 #1, #7). Ít ví nên mỗi ví một truy vấn.
      Promise.all(wallets.map(async (w) => {
        const [{ data: reading }, { data: latest }] = await Promise.all([
          supabase.from("raw_notifications").select("wallet_id, transaction_id, bank_balance, received_at")
            .eq("wallet_id", w.id).in("status", ["created", "matched"]).not("bank_balance", "is", null)
            .order("received_at", { ascending: false }).limit(1).maybeSingle(),
          supabase.from("transactions").select("id").or(`wallet_id.eq.${w.id},to_wallet_id.eq.${w.id}`)
            .order("created_at", { ascending: false }).limit(1).maybeSingle(),
        ]);
        const a = bankBalanceAlert(reading as BankReading | null, latest?.id ?? null, w.balance);
        return a ? [{ ...a, wallet_id: w.id }] : [];
      })),
    ]);
    if (seq !== loadSeq.current) return;
    setAlerts(perWallet.flat());
    setNegativeIds([...new Set((negSynced || []).map((r) => r.wallet_id as string))]);
    setUnreadable(count || 0);
    setCategories(cats || []);
    const ids = [...new Set((raws || []).map((r) => r.transaction_id as string))];
    if (!ids.length) return setItems([]);
    const { data: txs } = await supabase.from("transactions")
      .select("id, type, amount, wallet_id, to_wallet_id, category_id, description, note, created_at, wallets!transactions_wallet_id_fkey(name)")
      .in("id", ids);
    if (seq !== loadSeq.current) return;
    const byId = new Map((txs as unknown as Tx[] || []).map((t) => [t.id, t]));
    // Một giao dịch chuyển ví có thể khớp 2 thông báo (2 phía): chỉ hiện một lần.
    const seen = new Set<string>();
    setItems((raws || []).flatMap((r) => {
      const tx = byId.get(r.transaction_id as string);
      if (!tx || seen.has(tx.id)) return [];
      seen.add(tx.id);
      return [{ status: r.status as Item["status"], tx }];
    }));
  }, [wallets]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- tải lại khi Dashboard đọc lại ví (vd vừa sửa số dư)
  useEffect(() => { load(); }, [load]);

  const created = items.filter((i) => i.status === "created");
  const matched = items.filter((i) => i.status === "matched");
  const needsCategory = created.filter((i) => (i.tx.type === "INCOME" || i.tx.type === "EXPENSE") && !i.tx.category_id);

  const negatives = wallets.filter((w) => negativeIds.includes(w.id) && Number(w.balance) < 0);
  const walletOf = (id: string) => wallets.find((w) => w.id === id);
  const shownAlerts = alerts.filter((a) => walletOf(a.wallet_id));
  // Ví ẩn hoặc che số dư: không lộ số tiền trên Dashboard (reviewer S3 #9).
  const money = (w: WalletLite, n: number) => (w.is_hidden || w.is_balance_masked ? "••••" : fmt(n));

  if (!items.length && !unreadable && !shownAlerts.length && !negatives.length) return null;

  const setCategory = async (tx: Tx, categoryId: string) => {
    setBusy(true);
    try {
      // Chỉ đổi danh mục qua hàm DB, không gửi lại số tiền/ví/loại (không thể đưa số tiền về giá trị cũ).
      await updateTransactionDetails(supabase, tx.id, { category_id: categoryId });
      setItems((prev) => prev.map((i) => i.tx.id === tx.id ? { ...i, tx: { ...i.tx, category_id: categoryId } } : i));
      onChanged?.();
    } catch (err) {
      customToast.error(describeMoneyError(err));
    } finally {
      setBusy(false);
    }
  };

  const done = async () => {
    if (needsCategory.length && !warned) {
      setWarned(true);
      return;
    }
    setBusy(true);
    try {
      await markSyncReviewed(supabase, items.map((i) => i.tx.id));
      loadSeq.current++; // bỏ kết quả của lần tải đang chạy dở (đọc trước khi đánh dấu)
      setItems([]);
      setWarned(false);
    } catch (err) {
      customToast.error(describeMoneyError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-3xl bg-card border border-sky-500/40 p-5 space-y-3 shadow-sm" data-testid="sync-summary">
      <div className="flex items-center gap-2">
        <Landmark className="h-4 w-4 text-sky-500" />
        <h3 className="text-sm font-bold font-heading">
          {created.length ? `The bank recorded ${created.length} transaction${created.length > 1 ? "s" : ""}` : "Bank sync"}
        </h3>
      </div>

      {created.length > 0 && (
        <ul className="divide-y divide-border" data-testid="sync-summary-list">
          {created.map(({ tx }) => {
            const sign = tx.type === "INCOME" ? "+" : tx.type === "EXPENSE" ? "-" : "";
            const cats = categories.filter((c) => c.type === tx.type);
            const canCategorize = tx.type === "INCOME" || tx.type === "EXPENSE";
            return (
              <li key={tx.id} className="py-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                <span className={`font-bold tabular-nums ${sign === "+" ? "text-emerald-500" : "text-rose-500"}`}>{sign}{fmt(Number(tx.amount))}</span>
                <span className="text-muted-foreground">{tx.wallets?.name}</span>
                <span className="flex-1 min-w-0 truncate">{tx.description}</span>
                {canCategorize && (
                  <Select
                    value={tx.category_id || ""}
                    placeholder="Choose category"
                    testId="sync-summary-category"
                    disabled={busy}
                    className={`w-40 ${!tx.category_id ? "ring-1 ring-amber-500/60 rounded-xl" : ""}`}
                    onValueChange={(v) => setCategory(tx, v)}
                    options={cats.map((c) => ({ value: c.id, label: c.name }))}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      {matched.length > 0 && (
        <p className="text-xs text-muted-foreground flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          The bank confirmed {matched.length} transaction{matched.length > 1 ? "s" : ""} you had already recorded.
        </p>
      )}
      {shownAlerts.map((a) => {
        const w = walletOf(a.wallet_id)!;
        return (
          <div key={a.wallet_id} data-testid="sync-balance-alert" className="flex flex-wrap items-center gap-2 text-xs text-amber-700 dark:text-amber-400">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            <span className="flex-1 min-w-0">
              {/* Thẻ tín dụng nói theo dư nợ (số dư ví = − dư nợ) cho khỏi đọc nhầm dấu (reviewer S3 #3). */}
              <b>{w.name}</b>: Budger shows {w.is_credit_card ? "debt " : ""}{money(w, w.is_credit_card ? -w.balance : w.balance)},
              {" "}the bank says {w.is_credit_card ? "debt " : ""}{money(w, w.is_credit_card ? -a.bank_balance : a.bank_balance)}
              {" "}({new Date(a.received_at).toLocaleString([], { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}).
            </span>
            {onFixBalance && (
              <button
                type="button"
                data-testid="sync-balance-fix"
                onClick={() => onFixBalance(w, a.bank_balance)}
                className="px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold cursor-pointer"
              >
                Fix
              </button>
            )}
          </div>
        );
      })}
      {negatives.map((w) => (
        <p key={w.id} data-testid="sync-negative-alert" className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span><b>{w.name}</b> is below zero ({money(w, Number(w.balance))}). A transaction may be missing or recorded twice.</span>
        </p>
      ))}
      {unreadable > 0 && (
        <p className="text-xs text-muted-foreground">
          {unreadable} notification{unreadable > 1 ? "s" : ""} could not be read.{" "}
          <Link href="/bank-sync" className="text-sky-500 font-semibold hover:underline">Open Bank Sync</Link>
        </p>
      )}

      {items.length > 0 && (
        <div className="flex items-center justify-end gap-3 pt-2 border-t border-border">
          {warned && needsCategory.length > 0 && (
            <span className="text-[11px] text-amber-600 dark:text-amber-400" data-testid="sync-summary-warn">
              {needsCategory.length} still without a category. Tap Done again to skip.
            </span>
          )}
          <button
            type="button"
            data-testid="sync-summary-done"
            disabled={busy}
            onClick={done}
            className="px-4 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs cursor-pointer disabled:opacity-50"
          >
            Done
          </button>
        </div>
      )}
    </div>
  );
}
