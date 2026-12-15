import { describe, expect, test } from "vitest";
import { findSyncedTwin, freshEditRow, type SyncedTwin } from "./bank-sync";
import type { SupabaseClient } from "@supabase/supabase-js";

const tw = (id: string, at: string): SyncedTwin => ({
  id, type: "EXPENSE", amount: 30000, wallet_id: "w1", category_id: null, description: id, note: null, created_at: at,
});

// Client giả: mỗi bảng trả một kết quả cố định, ghi lại điều kiện lọc.
function fake(tables: Record<string, { data: unknown; error?: unknown }>) {
  const calls: unknown[][] = [];
  const client = {
    from(table: string) {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "gte", "lte", "in", "not", "abortSignal", "limit"]) {
        q[m] = (...a: unknown[]) => (calls.push([table, m, ...a]), q);
      }
      const res = { error: null, ...tables[table] };
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve(res).then(ok);
      q.maybeSingle = async () => res;
      return q;
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

describe("findSyncedTwin (Q39)", () => {
  const now = new Date("2026-12-16T04:00:00Z");

  test("chỉ hỏi với khoản thu/chi mới", async () => {
    const { client, calls } = fake({ transactions: { data: [tw("A", "2026-12-16T04:00:00Z")] } });
    expect(await findSyncedTwin(client, { id: "x", type: "EXPENSE", amount: 1, wallet_id: "w1" })).toBeNull();
    expect(await findSyncedTwin(client, { type: "TRANSFER", amount: 1, wallet_id: "w1" })).toBeNull();
    expect(calls).toHaveLength(0);
  });

  test("lọc đúng nguồn, ví, loại, số tiền, ±2 giờ", async () => {
    const { client, calls } = fake({ transactions: { data: [tw("A", "2026-12-16T03:00:00Z")] }, raw_notifications: { data: [] } });
    expect((await findSyncedTwin(client, { type: "EXPENSE", amount: 30000, wallet_id: "w1" }, now))?.id).toBe("A");
    expect(calls).toContainEqual(["transactions", "eq", "source", "notification"]);
    expect(calls).toContainEqual(["transactions", "eq", "amount", 30000]);
    expect(calls).toContainEqual(["transactions", "gte", "created_at", "2026-12-16T02:00:00.000Z"]);
    expect(calls).toContainEqual(["transactions", "lte", "created_at", "2026-12-16T06:00:00.000Z"]);
  });

  test("2 ly cà phê giống hệt: ưu tiên dòng chưa gộp, rồi dòng gần nhất (reviewer S2b #2)", async () => {
    const data = [tw("A", "2026-12-16T02:30:00Z"), tw("B", "2026-12-16T03:55:00Z")];
    const fresh = fake({ transactions: { data }, raw_notifications: { data: [] } });
    expect((await findSyncedTwin(fresh.client, { type: "EXPENSE", amount: 30000, wallet_id: "w1" }, now))?.id).toBe("B");
    const bMerged = fake({ transactions: { data }, raw_notifications: { data: [{ transaction_id: "B" }] } });
    expect((await findSyncedTwin(bMerged.client, { type: "EXPENSE", amount: 30000, wallet_id: "w1" }, now))?.id).toBe("A");
  });

  test("lỗi khi tra thì không chặn việc lưu", async () => {
    const { client } = fake({ transactions: { data: null, error: { message: "boom" } } });
    expect(await findSyncedTwin(client, { type: "INCOME", amount: 1, wallet_id: "w1" })).toBeNull();
  });
});

describe("freshEditRow (reviewer S2b #1)", () => {
  test("lấy số tiền, ví, loại MỚI NHẤT trong DB; chỉ đổi danh mục, mô tả, ghi chú", async () => {
    const { client } = fake({ transactions: { data: {
      id: "t1", type: "EXPENSE", amount: "55000", wallet_id: "w1", category_id: "c9", description: "HIGHLANDS", note: "n",
    } } });
    expect(await freshEditRow(client, "t1", { category_id: "c1", description: " Cà phê ", note: "" }))
      .toEqual({ id: "t1", type: "EXPENSE", amount: 55000, wallet_id: "w1", category_id: "c1", description: "Cà phê", note: "n" });
    expect(await freshEditRow(client, "t1", {})).toMatchObject({ category_id: "c9", description: "HIGHLANDS" });
  });

  test("dòng đã bị xóa thì báo TRANSACTION_NOT_FOUND", async () => {
    const { client } = fake({ transactions: { data: null } });
    await expect(freshEditRow(client, "t1", {})).rejects.toMatchObject({ code: "TRANSACTION_NOT_FOUND" });
  });
});
