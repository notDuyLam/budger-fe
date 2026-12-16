// Phía app của đồng bộ ngân hàng: hỏi trùng khi ghi tay (Q39) và đánh dấu "đã xem" (Q40, Q41).
import type { SupabaseClient } from "@supabase/supabase-js";
import { toMoneyError, type SaveRow } from "./money";

export interface SyncedTwin {
  id: string;
  type: "INCOME" | "EXPENSE";
  amount: number;
  wallet_id: string;
  category_id: string | null;
  description: string | null;
  note: string | null;
  created_at: string;
}

/** Cùng khung ±2 giờ với chiều ngược lại (thông báo tới sau khoản tự ghi, Q25). */
export const TWIN_WINDOW_MS = 2 * 60 * 60_000;

/**
 * Q39: khoản thu/chi MỚI sắp lưu tay có trùng một dòng ngân hàng đã ghi (cùng ví, loại, số tiền, ±2 giờ) không.
 * Ưu tiên dòng chưa xem (chưa gộp/duyệt), rồi dòng gần thời điểm nhất: mua 2 ly cà phê giống hệt thì lần ghi tay thứ hai
 * được hỏi về dòng ngân hàng CÒN LẠI, không phải dòng vừa gộp (reviewer S2b #2).
 * Lỗi hoặc quá 3 giây thì coi như không trùng: không chặn việc ghi chép vì một bước kiểm tra phụ.
 */
export async function findSyncedTwin(client: SupabaseClient, row: SaveRow, now = new Date()): Promise<SyncedTwin | null> {
  if (row.id || (row.type !== "INCOME" && row.type !== "EXPENSE")) return null;
  try {
    const signal = AbortSignal.timeout(3000);
    const { data, error } = await client
      .from("transactions")
      .select("id, type, amount, wallet_id, category_id, description, note, created_at")
      .eq("source", "notification")
      .eq("type", row.type)
      .eq("wallet_id", row.wallet_id)
      .eq("amount", row.amount)
      .gte("created_at", new Date(now.getTime() - TWIN_WINDOW_MS).toISOString())
      .lte("created_at", new Date(now.getTime() + TWIN_WINDOW_MS).toISOString())
      .abortSignal(signal)
      .limit(20);
    if (error || !data?.length) return null;
    const { data: seen } = await client.from("raw_notifications").select("transaction_id")
      .in("transaction_id", data.map((t) => t.id)).not("reviewed_at", "is", null).abortSignal(signal);
    const reviewed = new Set((seen || []).map((r) => r.transaction_id));
    const dist = (t: SyncedTwin) => Math.abs(new Date(t.created_at).getTime() - now.getTime());
    return ([...data] as SyncedTwin[])
      .sort((a, b) => Number(reviewed.has(a.id)) - Number(reviewed.has(b.id)) || dist(a) - dist(b))[0];
  } catch {
    return null;
  }
}

/**
 * Dòng sửa gửi save_transaction (hàm này ghi lại cả số tiền, ví, loại): đọc lại dòng NGAY trước khi lưu, để không đưa
 * số tiền về giá trị cũ nếu dòng vừa được sửa ở máy khác (reviewer S2b #1). Chỉ đổi danh mục, mô tả, ghi chú.
 */
export async function freshEditRow(
  client: SupabaseClient,
  id: string,
  patch: { category_id?: string | null; description?: string | null; note?: string | null },
): Promise<SaveRow> {
  const { data, error } = await client.from("transactions")
    .select("id, type, amount, wallet_id, category_id, description, note").eq("id", id).maybeSingle();
  if (error) throw toMoneyError(error);
  if (!data) throw toMoneyError({ message: "TRANSACTION_NOT_FOUND" });
  return {
    id: data.id,
    type: data.type,
    amount: Number(data.amount),
    wallet_id: data.wallet_id,
    category_id: patch.category_id || data.category_id,
    description: patch.description?.trim() || data.description,
    note: patch.note?.trim() || data.note,
  };
}

/** Báo cho nút chuông tải lại số đếm sau khi đánh dấu đã xem. */
export const SYNC_REVIEWED_EVENT = "budger:sync-reviewed";

export async function markSyncReviewed(client: SupabaseClient, transactionIds: string[]): Promise<number> {
  if (!transactionIds.length) return 0;
  const { data, error } = await client.rpc("mark_sync_reviewed", { p_transaction_ids: transactionIds });
  if (error) throw toMoneyError(error);
  if (typeof window !== "undefined") window.dispatchEvent(new Event(SYNC_REVIEWED_EVENT));
  return Number(data) || 0;
}

export interface BankReading {
  wallet_id: string;
  transaction_id: string | null;
  bank_balance: number | null; // thẻ tín dụng: = − dư nợ
  received_at: string;
}

/**
 * S3 (Q33): cảnh báo lệch số dư ngân hàng của một ví, tính tại lúc hiển thị (reviewer S3 #1).
 * Chỉ so khi giao dịch của lần đọc số dư gần nhất VẪN là giao dịch mới nhất của ví: khi đó số dư Budger hiện tại phải
 * bằng số dư ngân hàng. Có giao dịch sau đó (ghi bù khoản thiếu, sửa số dư...) thì không biết ngân hàng đã tính nó chưa,
 * nên không cảnh báo; thông báo kế tiếp sẽ đối chiếu lại. Trả null nếu không cảnh báo. Chỉ cảnh báo, không tự sửa.
 */
export function bankBalanceAlert(
  reading: BankReading | null,
  latestTxId: string | null,
  walletBalance: number,
): { diff: number; bank_balance: number; received_at: string } | null {
  if (!reading || reading.bank_balance == null || !reading.transaction_id) return null;
  if (reading.transaction_id !== latestTxId) return null;
  const diff = Number(walletBalance) - Number(reading.bank_balance);
  return diff === 0 ? null : { diff, bank_balance: Number(reading.bank_balance), received_at: reading.received_at };
}
