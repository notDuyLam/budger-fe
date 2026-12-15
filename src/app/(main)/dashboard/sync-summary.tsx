"use client";

// Q40: thẻ "Ngân hàng đã ghi N khoản" ở đầu Dashboard. Không chặn màn hình; khoản chưa có danh mục chọn ngay tại chỗ;
// bấm Done thì đánh dấu đã xem (Q41: lưu trong DB, xem trên máy này thì máy khác không hiện lại).
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Landmark, CheckCircle2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { saveTransactions, describeMoneyError } from "@/lib/money";
import { freshEditRow, markSyncReviewed } from "@/lib/bank-sync";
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

export default function SyncSummaryCard({ onChanged }: { onChanged?: () => void }) {
  const [items, setItems] = useState<Item[]>([]);
  const [unreadable, setUnreadable] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [busy, setBusy] = useState(false);
  const [warned, setWarned] = useState(false);

  const load = useCallback(async () => {
    const [{ data: raws }, { count }, { data: cats }] = await Promise.all([
      supabase.from("raw_notifications").select("status, transaction_id")
        .in("status", ["created", "matched"]).is("reviewed_at", null).not("transaction_id", "is", null)
        .order("received_at", { ascending: false }).limit(50),
      supabase.from("raw_notifications").select("id", { count: "exact", head: true }).in("status", ["pending", "unparsed"]),
      supabase.from("categories").select("id, name, type").order("name"),
    ]);
    setUnreadable(count || 0);
    setCategories(cats || []);
    const ids = [...new Set((raws || []).map((r) => r.transaction_id as string))];
    if (!ids.length) return setItems([]);
    const { data: txs } = await supabase.from("transactions")
      .select("id, type, amount, wallet_id, to_wallet_id, category_id, description, note, created_at, wallets!transactions_wallet_id_fkey(name)")
      .in("id", ids);
    const byId = new Map((txs as unknown as Tx[] || []).map((t) => [t.id, t]));
    // Một giao dịch chuyển ví có thể khớp 2 thông báo (2 phía): chỉ hiện một lần.
    const seen = new Set<string>();
    setItems((raws || []).flatMap((r) => {
      const tx = byId.get(r.transaction_id as string);
      if (!tx || seen.has(tx.id)) return [];
      seen.add(tx.id);
      return [{ status: r.status as Item["status"], tx }];
    }));
  }, []);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- tải dữ liệu lần đầu
  useEffect(() => { load(); }, [load]);

  const created = items.filter((i) => i.status === "created");
  const matched = items.filter((i) => i.status === "matched");
  const needsCategory = created.filter((i) => (i.tx.type === "INCOME" || i.tx.type === "EXPENSE") && !i.tx.category_id);

  if (!items.length && !unreadable) return null;

  const setCategory = async (tx: Tx, categoryId: string) => {
    setBusy(true);
    try {
      // Sửa qua save_transaction, đọc lại dòng ngay trước khi lưu (không đưa số tiền về giá trị cũ): chỉ đổi danh mục.
      await saveTransactions(supabase, [await freshEditRow(supabase, tx.id, { category_id: categoryId })]);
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
