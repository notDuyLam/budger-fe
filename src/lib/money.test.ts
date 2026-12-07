import { describe, expect, it, vi } from "vitest";
import {
  describeMoneyError,
  isBalanceSyncDue,
  isReportable,
  MoneyError,
  needsLargeConfirm,
  saveTransactions,
  openDebts,
  paidOnBehalfRows,
  parseVndInput,
  pickOldestOpenDebt,
  summarizeDebt,
  toMoneyError,
  txWalletEffect,
  type TxLike,
} from "./money";

const tx = (p: Partial<TxLike> & Pick<TxLike, "id" | "type" | "amount">): TxLike => ({
  wallet_id: "w1",
  created_at: "2026-11-01T00:00:00Z",
  ...p,
});

describe("toMoneyError / describeMoneyError", () => {
  it("đọc mã lỗi và details JSON từ PostgREST", () => {
    const e = toMoneyError({
      message: "INSUFFICIENT_BALANCE",
      details: '{"wallet_id":"w1","wallet_name":"Cash","balance":50000,"change":-80000}',
      code: "P0001",
    });
    expect(e.code).toBe("INSUFFICIENT_BALANCE");
    expect(describeMoneyError(e)).toBe('"Cash" doesn\'t have enough money. Only 50,000 VND left.');
  });

  it("lỗi quyền (ghi thẳng số dư) và khóa ngoại có câu dễ hiểu", () => {
    expect(toMoneyError({ message: "permission denied for table wallets", code: "42501" }).code).toBe("PERMISSION_DENIED");
    expect(toMoneyError({ message: "violates foreign key", code: "23503" }).code).toBe("LINKED_RECORDS");
  });

  it("mỗi mã của DB đều có câu riêng, không lộ mã thô", () => {
    for (const code of ["INVALID_AMOUNT", "DEBT_HAS_REPAYMENTS", "DEBT_LOCKED", "CREDIT_FLAG_NEGATIVE", "REPAYMENT_TARGET_INVALID",
      "WALLET_HAS_TRANSACTIONS", "PARTNER_HAS_TRANSACTIONS"]) {
      const msg = describeMoneyError(new MoneyError(code));
      expect(msg).not.toContain(code);
      expect(msg.length).toBeGreaterThan(10);
    }
    expect(describeMoneyError(new MoneyError("DEBT_AMOUNT_BELOW_PAID", { paid: 40000 }))).toContain("40,000 VND");
  });

  it("lỗi lạ có câu chung chung, không lộ thông báo thô (reviewer M3 #4)", () => {
    expect(describeMoneyError({ message: "boom internal" })).toBe("Something went wrong. Please try again.");
  });

  it("tràn số, sai định dạng, mất mạng có câu riêng", () => {
    expect(describeMoneyError({ message: "numeric field overflow", code: "22003" })).toBe("That amount is too large.");
    expect(toMoneyError({ message: "invalid input syntax for type uuid", code: "22P02" }).code).toBe("INVALID_PAYLOAD");
    expect(describeMoneyError(new TypeError("Failed to fetch"))).toContain("won't record it twice");
  });
});

describe("txWalletEffect (khớp hàm DB tx_effect)", () => {
  it("thu, chi, nợ", () => {
    expect(txWalletEffect(tx({ id: "a", type: "INCOME", amount: 100 }))).toBe(100);
    expect(txWalletEffect(tx({ id: "a", type: "EXPENSE", amount: 100 }))).toBe(-100);
    expect(txWalletEffect(tx({ id: "a", type: "DEBT_LENT", amount: 100 }))).toBe(-100);
    expect(txWalletEffect(tx({ id: "a", type: "DEBT_BORROWED", amount: 100 }))).toBe(100);
  });
  it("trả nợ và điều chỉnh theo direction", () => {
    expect(txWalletEffect(tx({ id: "a", type: "DEBT_REPAYMENT", amount: 100, direction: 1 }))).toBe(100);
    expect(txWalletEffect(tx({ id: "a", type: "DEBT_REPAYMENT", amount: 100, direction: -1 }))).toBe(-100);
    expect(txWalletEffect(tx({ id: "a", type: "ADJUSTMENT", amount: "350000", direction: -1 }))).toBe(-350000);
  });
  it("chuyển ví: ví nguồn trừ, ví đích cộng", () => {
    const t = tx({ id: "a", type: "TRANSFER", amount: 300, wallet_id: "w1", to_wallet_id: "w2" });
    expect(txWalletEffect(t)).toBe(-300);
    expect(txWalletEffect(t, "w1")).toBe(-300);
    expect(txWalletEffect(t, "w2")).toBe(300);
  });
});

describe("isReportable", () => {
  it("chỉ tính INCOME và EXPENSE", () => {
    expect(["INCOME", "EXPENSE", "TRANSFER", "DEBT_LENT", "DEBT_REPAYMENT", "ADJUSTMENT"].filter(isReportable)).toEqual(["INCOME", "EXPENSE"]);
  });
});

describe("summarizeDebt / openDebts / pickOldestOpenDebt (spec debts.md)", () => {
  const all: TxLike[] = [
    tx({ id: "lent100", type: "DEBT_LENT", amount: 100000, debt_partner_id: "p1", created_at: "2026-11-01T00:00:00Z" }),
    tx({ id: "lent50", type: "DEBT_LENT", amount: 50000, debt_partner_id: "p1", created_at: "2026-11-02T00:00:00Z" }),
    tx({ id: "borrow", type: "DEBT_BORROWED", amount: 200000, debt_partner_id: "p1", created_at: "2026-11-03T00:00:00Z", due_date: "2026-11-05T00:00:00Z" }),
    tx({ id: "r1", type: "DEBT_REPAYMENT", amount: 30000, direction: 1, repays_transaction_id: "lent100" }),
    tx({ id: "minh", type: "DEBT_LENT", amount: 100000, debt_partner_id: "p2" }),
    tx({ id: "r2", type: "DEBT_REPAYMENT", amount: 120000, direction: 1, repays_transaction_id: "minh" }),
  ];

  it("trả một phần: còn nợ 70k, Partially paid", () => {
    const s = summarizeDebt(all[0], all);
    expect(s).toMatchObject({ principal: 100000, paid: 30000, remaining: 70000, overpaid: 0, tag: "PARTIAL" });
  });
  it("chưa trả đồng nào: Unpaid; quá hạn khi còn nợ", () => {
    const s = summarizeDebt(all[2], all, new Date("2026-11-10T00:00:00Z"));
    expect(s.tag).toBe("UNPAID");
    expect(s.overdue).toBe(true);
  });
  it("trả dư: Paid, còn nợ 0, trả dư 20k", () => {
    expect(summarizeDebt(all[4], all)).toMatchObject({ remaining: 0, overpaid: 20000, tag: "PAID", overdue: false });
  });
  it("khoản cũ nhất theo đúng chiều", () => {
    expect(pickOldestOpenDebt(all, "p1", "THEY_PAY_ME")?.id).toBe("lent100");
    expect(pickOldestOpenDebt(all, "p1", "I_PAY_THEM")?.id).toBe("borrow");
    expect(pickOldestOpenDebt(all, "p2", "THEY_PAY_ME")).toBeNull();
    expect(pickOldestOpenDebt(all, "nobody", "THEY_PAY_ME")).toBeNull();
  });
  it("openDebts: chỉ khoản còn nợ, cũ nhất trước", () => {
    expect(openDebts(all, "p1").map((d) => d.id)).toEqual(["lent100", "lent50", "borrow"]);
  });
});

describe("parseVndInput", () => {
  it("nhận số có dấu chấm hàng nghìn", () => {
    expect(parseVndInput("1.000.000")).toBe(1000000);
    expect(parseVndInput("20000")).toBe(20000);
  });
  it("từ chối số lẻ, chữ, rỗng", () => {
    expect(parseVndInput("")).toBeNaN();
    expect(parseVndInput("12a")).toBeNaN();
    expect(parseVndInput("-5")).toBeNaN();
  });
});

describe("paidOnBehalfRows (Q21)", () => {
  it("chi 30k + đi vay 30k cùng ví; đối tác mới đi qua new_partner_name", () => {
    const rows = paidOnBehalfRows({ amount: 30000, walletId: "w1", categoryId: "c1", description: "Bánh mì", newPartnerName: "Bảo" });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ type: "EXPENSE", amount: 30000, wallet_id: "w1", category_id: "c1" });
    expect(rows[1]).toMatchObject({ type: "DEBT_BORROWED", amount: 30000, wallet_id: "w1", new_partner_name: "Bảo", debt_partner_id: null });
    const net = rows.reduce((s, r) => s + txWalletEffect({ ...r, wallet_id: r.wallet_id }), 0);
    expect(net).toBe(0);
  });
  it("đối tác có sẵn thì dùng id, không tạo mới", () => {
    const rows = paidOnBehalfRows({ amount: 1, walletId: "w1", categoryId: null, description: "x", partnerId: "p1", newPartnerName: "Bảo" });
    expect(rows[1]).toMatchObject({ debt_partner_id: "p1", new_partner_name: null });
  });
});

describe("needsLargeConfirm", () => {
  it("trên 5 triệu thì hỏi lại, đúng 5 triệu thì không", () => {
    expect(needsLargeConfirm("EXPENSE", 5_000_001)).toBe(true);
    expect(needsLargeConfirm("EXPENSE", 5_000_000)).toBe(false);
    for (const t of ["INCOME", "DEBT_LENT", "DEBT_BORROWED", "DEBT_REPAYMENT"]) expect(needsLargeConfirm(t, 100_000_000_000)).toBe(true);
  });
  it("chuyển ví và điều chỉnh số dư không bao giờ hỏi", () => {
    expect(needsLargeConfirm("TRANSFER", 100_000_000_000)).toBe(false);
    expect(needsLargeConfirm("ADJUSTMENT", 100_000_000_000)).toBe(false);
  });
});

describe("isBalanceSyncDue", () => {
  const now = new Date("2026-12-31T12:00:00Z");
  it("đủ 30 ngày thì nhắc, 29 ngày thì chưa", () => {
    expect(isBalanceSyncDue("2026-12-01T12:00:00Z", now)).toBe(true);
    expect(isBalanceSyncDue("2026-12-02T12:00:00Z", now)).toBe(false);
  });
});

describe("saveTransactions: mã chống trùng (BUG-015)", () => {
  const row = { type: "EXPENSE" as const, amount: 30000, wallet_id: "w1", description: "cafe" };
  const fakeClient = (results: { error: unknown }[]) => {
    const ids: string[] = [];
    const client = {
      rpc: async (_fn: string, args: { p_request_id: string }) => {
        ids.push(args.p_request_id);
        const r = results.shift()!;
        return { data: r.error ? null : ["t1"], error: r.error };
      },
    };
    return { client: client as unknown as Parameters<typeof saveTransactions>[0], ids };
  };

  it("lỗi mạng rồi gửi lại cùng nội dung: dùng lại mã cũ; thành công xong thì lần sau mã mới", async () => {
    const { client, ids } = fakeClient([{ error: { message: "TypeError: Failed to fetch" } }, { error: null }, { error: null }]);
    await expect(saveTransactions(client, [row])).rejects.toMatchObject({ code: "NETWORK" });
    await saveTransactions(client, [row]);
    await saveTransactions(client, [row]);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[1]);
  });

  it("lỗi bất kỳ (kể cả 502 không nhận ra là lỗi mạng) vẫn giữ mã; nội dung đổi thì mã mới", async () => {
    const { client, ids } = fakeClient([{ error: { message: "Bad Gateway" } }, { error: null }, { error: null }]);
    await expect(saveTransactions(client, [row])).rejects.toBeTruthy();
    await saveTransactions(client, [row]);
    await saveTransactions(client, [{ ...row, amount: 40000 }]);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[1]);
  });

  it("quá 2 phút thì gửi lại cùng nội dung là giao dịch mới (không bị nuốt)", async () => {
    vi.useFakeTimers();
    try {
      const { client, ids } = fakeClient([{ error: { message: "Failed to fetch" } }, { error: null }]);
      await expect(saveTransactions(client, [row])).rejects.toMatchObject({ code: "NETWORK" });
      vi.advanceTimersByTime(2 * 60_000 + 1);
      await saveTransactions(client, [row]);
      expect(ids[1]).not.toBe(ids[0]);
    } finally {
      vi.useRealTimers();
    }
  });
});

