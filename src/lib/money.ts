// Lớp gọi các hàm tiền trong DB (ARCHITECTURE 2.2, docs/reference/database.md) và các hàm thuần dùng chung cho giao diện.
// Mọi thao tác ghi tiền đi qua đây: không page nào được insert/update thẳng bảng transactions hay cột wallets.balance.
import type { SupabaseClient } from "@supabase/supabase-js";

export type TxType =
  | "INCOME"
  | "EXPENSE"
  | "TRANSFER"
  | "DEBT_LENT"
  | "DEBT_BORROWED"
  | "DEBT_REPAYMENT"
  | "ADJUSTMENT";

/** Một dòng gửi cho save_transaction. Khi sửa (có id) phải gửi đủ trường. */
export interface SaveRow {
  id?: string;
  type: Exclude<TxType, "ADJUSTMENT">;
  amount: number;
  wallet_id: string;
  to_wallet_id?: string | null;
  category_id?: string | null;
  debt_partner_id?: string | null;
  new_partner_name?: string | null;
  repays_transaction_id?: string | null;
  /** Chỉ với DEBT_REPAYMENT tạo mới: chia vào nhiều khoản theo plan_repayment (mặc định true). */
  split?: boolean;
  due_date?: string | null;
  description?: string | null;
  note?: string | null;
}

export interface RepaymentPart {
  debt_id: string;
  amount: number;
}

// ---------------------------------------------------------------------------------------------
// Lỗi
// ---------------------------------------------------------------------------------------------

export class MoneyError extends Error {
  code: string;
  details: Record<string, unknown>;
  constructor(code: string, details: Record<string, unknown> = {}, raw?: string) {
    super(raw || code);
    this.name = "MoneyError";
    this.code = code;
    this.details = details;
  }
}

const KNOWN_CODES = new Set([
  "NOT_AUTHENTICATED", "INVALID_AMOUNT", "INSUFFICIENT_BALANCE", "WALLET_NOT_OWNED", "INVALID_TRANSFER",
  "CATEGORY_NOT_OWNED", "PARTNER_NOT_OWNED", "PARTNER_REQUIRED", "REPAYMENT_TARGET_INVALID",
  "DEBT_HAS_REPAYMENTS", "DEBT_AMOUNT_BELOW_PAID", "DEBT_LOCKED", "INVALID_ADJUSTMENT",
  "CREDIT_FLAG_NEGATIVE", "SOURCE_NOT_ALLOWED", "TRANSACTION_NOT_FOUND", "WALLET_NOT_FOUND", "INVALID_PAYLOAD",
  "WALLET_HAS_TRANSACTIONS", "PARTNER_HAS_TRANSACTIONS", "BALANCE_CHANGED",
]);

/** Chuyển lỗi PostgREST ({ message, details, code }) thành MoneyError có mã. */
export function toMoneyError(err: unknown): MoneyError {
  if (err instanceof MoneyError) return err;
  const e = (err ?? {}) as { message?: string; details?: string | null; code?: string };
  const message = e.message || "UNKNOWN";
  let details: Record<string, unknown> = {};
  if (e.details) {
    try {
      const parsed = JSON.parse(e.details);
      if (parsed && typeof parsed === "object") details = parsed as Record<string, unknown>;
    } catch {
      details = { raw: e.details };
    }
  }
  if (KNOWN_CODES.has(message)) return new MoneyError(message, details, message);
  if (e.code === "42501") return new MoneyError("PERMISSION_DENIED", details, message);
  if (e.code === "23503") return new MoneyError("LINKED_RECORDS", details, message);
  if (e.code === "22003") return new MoneyError("AMOUNT_TOO_LARGE", details, message);
  if (e.code === "22P02") return new MoneyError("INVALID_PAYLOAD", details, message);
  if (err instanceof TypeError || /failed to fetch|network|load failed/i.test(message)) return new MoneyError("NETWORK", details, message);
  return new MoneyError("UNKNOWN", { ...details, message }, message);
}

export const formatVnd = (value: number) => `${Math.round(value).toLocaleString("en-US")} VND`;

/** Câu báo lỗi cho người dùng (giao diện tiếng Anh, Q8). */
export function describeMoneyError(err: unknown): string {
  const e = toMoneyError(err);
  const d = e.details;
  switch (e.code) {
    case "INSUFFICIENT_BALANCE": {
      const name = typeof d.wallet_name === "string" ? d.wallet_name : "This wallet";
      const left = typeof d.balance === "number" ? ` Only ${formatVnd(d.balance)} left.` : "";
      return `"${name}" doesn't have enough money.${left}`;
    }
    case "INVALID_AMOUNT":
      return "Amount must be a whole number greater than 0.";
    case "ALREADY_MATCHED":
      return "The bank has since matched your entry to another notification, so both entries are kept.";
    case "BALANCE_CHANGED":
      return "This wallet's balance just changed (maybe a bank notification). Close and open it again, then check the new balance.";
    case "INVALID_TRANSFER":
      return d.reason === "same_wallet"
        ? "Source and destination wallets must be different."
        : "Choose a destination wallet.";
    case "WALLET_NOT_OWNED":
    case "WALLET_NOT_FOUND":
      return "This wallet is not available. Refresh and try again.";
    case "CATEGORY_NOT_OWNED":
      return "This category is not available. Refresh and try again.";
    case "PARTNER_NOT_OWNED":
      return "This contact is not available. Refresh and try again.";
    case "PARTNER_REQUIRED":
      return "Choose a debt contact.";
    case "REPAYMENT_TARGET_INVALID":
      return "Choose which debt this repayment is for.";
    case "DEBT_HAS_REPAYMENTS":
      return "This debt already has repayments. Delete the repayments first.";
    case "DEBT_AMOUNT_BELOW_PAID":
      return typeof d.paid === "number"
        ? `The amount can't be lower than what has already been repaid (${formatVnd(d.paid)}).`
        : "The amount can't be lower than what has already been repaid.";
    case "DEBT_LOCKED":
      return "This debt already has repayments, so its type and contact can't be changed.";
    case "CREDIT_FLAG_NEGATIVE":
      return "This wallet is negative. Bring its balance to 0 or more before turning off the credit card option.";
    case "NOT_AUTHENTICATED":
      return "Your session has expired. Please sign in again.";
    case "TRANSACTION_NOT_FOUND":
      return "This transaction no longer exists. Refresh and try again.";
    case "PERMISSION_DENIED":
      return "This change isn't allowed directly. Please use the form.";
    case "WALLET_HAS_TRANSACTIONS":
      return "This wallet already has transactions, so it can't be deleted (that would change your history). Turn on \"Hide Wallet\" instead.";
    case "PARTNER_HAS_TRANSACTIONS":
      return "This contact already has debts or repayments, so it can't be deleted.";
    case "LINKED_RECORDS":
      return "This item is linked to other records (for example repayments in another wallet) and can't be deleted yet.";
    case "INVALID_ADJUSTMENT":
    case "SOURCE_NOT_ALLOWED":
    case "INVALID_PAYLOAD":
      return "Something was wrong with the data sent. Refresh and try again.";
    case "AMOUNT_TOO_LARGE":
      return "That amount is too large.";
    case "NETWORK":
      // Lưu giao dịch đã chống trùng (BUG-015): bấm Lưu lại với cùng nội dung không ghi 2 lần.
      return "Couldn't reach the server. Check your connection and try again. Saving the same transaction again won't record it twice.";
    default:
      console.error("Unexpected error:", e.details.message ?? e);
      return "Something went wrong. Please try again.";
  }
}

// ---------------------------------------------------------------------------------------------
// Gọi hàm DB
// ---------------------------------------------------------------------------------------------

// BUG-015: lần lưu bị lỗi (mất mạng, 502...) có thể đã vào DB. Gửi lại ĐÚNG nội dung đó trong 2 phút thì dùng lại mã cũ,
// DB trả kết quả lần trước. Lỗi do DB báo thì dòng mã cũng bị hủy theo, nên dùng lại mã vẫn an toàn (reviewer 2026-12-07 #2).
// Quá 2 phút thì coi là giao dịch mới, để một khoản giống hệt ghi sau không bị "nuốt" (reviewer 2026-12-07 #1).
const SAVE_RETRY_WINDOW_MS = 2 * 60_000;
let pendingSave: { payload: string; requestId: string; at: number } | null = null;

/** Lưu một hoặc nhiều dòng trong một lần (thành công hết hoặc không có gì thay đổi). Trả về id theo thứ tự. */
export async function saveTransactions(client: SupabaseClient, rows: SaveRow[]): Promise<string[]> {
  const payload = JSON.stringify(rows);
  const reuse = pendingSave && pendingSave.payload === payload && Date.now() - pendingSave.at < SAVE_RETRY_WINDOW_MS;
  const requestId = reuse ? pendingSave!.requestId : crypto.randomUUID();
  pendingSave = { payload, requestId, at: reuse ? pendingSave!.at : Date.now() };
  const { data, error } = await client.rpc("save_transaction", { p_rows: rows, p_request_id: requestId });
  if (error) throw toMoneyError(error);
  pendingSave = null;
  return (data as string[]) || [];
}

export async function deleteTransaction(client: SupabaseClient, id: string): Promise<void> {
  const { error } = await client.rpc("delete_transaction", { p_id: id });
  if (error) throw toMoneyError(error);
}

/** Ghi một dòng ADJUSTMENT cho phần chênh lệch. Trả về id dòng, hoặc null nếu số dư không đổi. */
export async function adjustWalletBalance(
  client: SupabaseClient,
  walletId: string,
  newBalance: number,
  note?: string | null,
  /** Số dư người dùng đang thấy: DB từ chối (BALANCE_CHANGED) nếu số dư thật đã khác, vd ngân hàng vừa ghi thêm. */
  expectedBalance?: number,
): Promise<string | null> {
  const { data, error } = await client.rpc("adjust_wallet_balance", {
    p_wallet_id: walletId,
    p_new_balance: newBalance,
    p_note: note ?? null,
    p_expected_balance: expectedBalance ?? null,
  });
  if (error) throw toMoneyError(error);
  return (data as string | null) ?? null;
}

/** Chỉ đổi danh mục / mô tả / ghi chú (không gửi lại số tiền, ví, loại). Giá trị trống = giữ nguyên. */
export async function updateTransactionDetails(
  client: SupabaseClient,
  id: string,
  details: { category_id?: string | null; description?: string | null; note?: string | null },
): Promise<void> {
  const { error } = await client.rpc("update_transaction_details", {
    p_id: id,
    p_category_id: details.category_id || null,
    p_description: details.description ?? null,
    p_note: details.note ?? null,
  });
  if (error) throw toMoneyError(error);
}

export interface CreateWalletInput {
  name: string;
  initialBalance?: number;
  isCreditCard?: boolean;
  isHidden?: boolean;
  isBalanceMasked?: boolean;
  color?: string | null;
  icon?: string | null;
}

export async function createWallet(client: SupabaseClient, w: CreateWalletInput): Promise<string> {
  const { data, error } = await client.rpc("create_wallet", {
    p_name: w.name,
    p_initial_balance: w.initialBalance ?? 0,
    p_is_credit_card: w.isCreditCard ?? false,
    p_is_hidden: w.isHidden ?? false,
    p_is_balance_masked: w.isBalanceMasked ?? false,
    p_color: w.color ?? null,
    p_icon: w.icon ?? null,
  });
  if (error) throw toMoneyError(error);
  return data as string;
}

/** Xem trước cách chia một lần trả (Q11). Cùng logic với lúc lưu. */
export async function planRepayment(client: SupabaseClient, debtId: string, amount: number): Promise<RepaymentPart[]> {
  const { data, error } = await client.rpc("plan_repayment", { p_debt_id: debtId, p_amount: amount });
  if (error) throw toMoneyError(error);
  return ((data as { debt_id: string; amount: number | string }[]) || []).map((r) => ({
    debt_id: r.debt_id,
    amount: Number(r.amount),
  }));
}

// ---------------------------------------------------------------------------------------------
// Hàm thuần
// ---------------------------------------------------------------------------------------------

export interface TxLike {
  id: string;
  type: string;
  amount: number | string;
  direction?: number | null;
  wallet_id: string;
  to_wallet_id?: string | null;
  debt_partner_id?: string | null;
  repays_transaction_id?: string | null;
  status?: string | null;
  due_date?: string | null;
  created_at: string;
  description?: string | null;
}

/** Ảnh hưởng (có dấu) của một dòng lên một ví. Không truyền ví thì tính cho ví nguồn. Khớp hàm DB tx_effect. */
export function txWalletEffect(tx: Pick<TxLike, "type" | "amount" | "direction" | "wallet_id" | "to_wallet_id">, walletId?: string): number {
  const amount = Number(tx.amount);
  if (walletId && tx.type === "TRANSFER" && tx.to_wallet_id === walletId && tx.wallet_id !== walletId) return amount;
  switch (tx.type) {
    case "INCOME":
    case "DEBT_BORROWED":
      return amount;
    case "EXPENSE":
    case "DEBT_LENT":
    case "TRANSFER":
      return -amount;
    case "DEBT_REPAYMENT":
    case "ADJUSTMENT":
      return (tx.direction ?? 0) * amount;
    default:
      return 0;
  }
}

/** Báo cáo thu chi chỉ tính INCOME và EXPENSE (spec transactions.md). ADJUSTMENT không bao giờ được tính. */
export const isReportable = (type: string) => type === "INCOME" || type === "EXPENSE";

// shortcut: ngưỡng cố định 5.000.000đ (người dùng chốt 2026-12-07); cần đổi theo từng người thì làm phần cài đặt.
export const LARGE_TX_THRESHOLD = 5_000_000;

/** Giao dịch lớn phải hỏi lại trước khi lưu (chặn gõ thừa số 0, AI đọc sai). Chuyển ví và điều chỉnh số dư không hỏi. */
export const needsLargeConfirm = (type: string, amount: number) =>
  type !== "TRANSFER" && type !== "ADJUSTMENT" && amount > LARGE_TX_THRESHOLD;

// shortcut: nhắc sau 30 ngày cố định (người dùng chốt 2026-12-07); cần đổi theo từng ví thì thêm cài đặt.
export const BALANCE_SYNC_REMINDER_DAYS = 30;

/** Ví sinh lời: đã quá 30 ngày kể từ lần cập nhật số dư gần nhất (ADJUSTMENT hoặc giao dịch đồng bộ ngân hàng) thì nhắc. */
export const isBalanceSyncDue = (lastSyncIso: string, now: Date = new Date()) =>
  now.getTime() - new Date(lastSyncIso).getTime() >= BALANCE_SYNC_REMINDER_DAYS * 86_400_000;

export type DebtTag = "UNPAID" | "PARTIAL" | "PAID";

export interface DebtSummary {
  id: string;
  type: "DEBT_LENT" | "DEBT_BORROWED";
  principal: number;
  paid: number;
  remaining: number;
  overpaid: number;
  tag: DebtTag;
  overdue: boolean;
  repayments: TxLike[];
}

/** Còn nợ, đã trả, trả dư, tag (Unpaid / Partially paid / Paid) và quá hạn của một khoản nợ (spec debts.md). */
export function summarizeDebt(debt: TxLike, allTxs: TxLike[], now: Date = new Date()): DebtSummary {
  const repayments = allTxs.filter((t) => t.type === "DEBT_REPAYMENT" && t.repays_transaction_id === debt.id);
  const principal = Number(debt.amount);
  const paid = repayments.reduce((s, r) => s + Number(r.amount), 0);
  const remaining = Math.max(0, principal - paid);
  const overpaid = Math.max(0, paid - principal);
  const tag: DebtTag = paid <= 0 ? "UNPAID" : remaining > 0 ? "PARTIAL" : "PAID";
  const overdue = remaining > 0 && !!debt.due_date && new Date(debt.due_date).getTime() < now.getTime();
  return {
    id: debt.id,
    type: debt.type as "DEBT_LENT" | "DEBT_BORROWED",
    principal,
    paid,
    remaining,
    overpaid,
    tag,
    overdue,
    repayments,
  };
}

export type RepaymentDirection = "THEY_PAY_ME" | "I_PAY_THEM";

/** "A trả tôi" là trả cho khoản mình CHO VAY; "tôi trả A" là trả cho khoản mình ĐI VAY. */
export const debtTypeForDirection = (dir: RepaymentDirection) => (dir === "THEY_PAY_ME" ? "DEBT_LENT" : "DEBT_BORROWED");

/** Các khoản còn nợ của một đối tác (có thể lọc theo loại), cũ nhất trước. */
export function openDebts(allTxs: TxLike[], partnerId: string, type?: "DEBT_LENT" | "DEBT_BORROWED"): DebtSummary[] {
  return allTxs
    .filter((t) => (t.type === "DEBT_LENT" || t.type === "DEBT_BORROWED") && t.debt_partner_id === partnerId)
    .filter((t) => !type || t.type === type)
    .map((t) => summarizeDebt(t, allTxs))
    .filter((s) => s.remaining > 0)
    .sort((a, b) => {
      const ta = allTxs.find((t) => t.id === a.id)!.created_at;
      const tb = allTxs.find((t) => t.id === b.id)!.created_at;
      return ta < tb ? -1 : ta > tb ? 1 : a.id < b.id ? -1 : 1;
    });
}

/** Khoản cũ nhất còn nợ theo đúng chiều (spec debts.md: AI và form mặc định chọn khoản cũ nhất). */
export function pickOldestOpenDebt(allTxs: TxLike[], partnerId: string, dir: RepaymentDirection): DebtSummary | null {
  return openDebts(allTxs, partnerId, debtTypeForDirection(dir))[0] ?? null;
}

/** "1.000.000" hoặc "1000000" → 1000000. Trả NaN nếu không phải số nguyên dương hợp lệ. */
export function parseVndInput(raw: string): number {
  const digits = (raw || "").replace(/[.,\s]/g, "");
  if (!/^\d+$/.test(digits)) return NaN;
  return parseInt(digits, 10);
}

/**
 * Các dòng cần lưu cho thẻ AI "người khác trả hộ" (Q21): chi tiêu + đi vay cùng số tiền, cùng ví.
 * Ví không đổi, nợ đối tác tăng, chi tiêu được ghi nhận.
 */
export function paidOnBehalfRows(input: {
  amount: number;
  walletId: string;
  categoryId: string | null;
  description: string;
  note?: string | null;
  partnerId?: string | null;
  newPartnerName?: string | null;
}): SaveRow[] {
  return [
    {
      type: "EXPENSE",
      amount: input.amount,
      wallet_id: input.walletId,
      category_id: input.categoryId,
      description: input.description,
      note: input.note ?? null,
    },
    {
      type: "DEBT_BORROWED",
      amount: input.amount,
      wallet_id: input.walletId,
      debt_partner_id: input.partnerId ?? null,
      new_partner_name: input.partnerId ? null : input.newPartnerName ?? null,
      description: `Paid on my behalf: ${input.description}`,
      note: input.note ?? null,
    },
  ];
}
