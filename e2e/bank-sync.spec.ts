// Đồng bộ ngân hàng (spec: docs/product/features/bank-notification-sync.md). Edge function `notify` chỉ có trên staging.
import { expect, test } from "./fixtures";
import { isStaging } from "./local-env";
import { admin, functionsUrl, login, newUser, userClient } from "./money-helpers";

test.skip(!isStaging, "edge function notify chỉ deploy trên staging (E2E_TARGET=staging)");

const send = (key: string | null, body: string, type = "application/x-www-form-urlencoded") =>
  fetch(`${functionsUrl}/notify`, {
    method: "POST",
    headers: { "Content-Type": type, ...(key ? { "x-sync-key": key } : {}) },
    body,
  });

test("S1: tạo khóa trên giao diện, điện thoại gửi thông báo thì hiện ở Bank Sync", async ({ page }) => {
  const u = await newUser("sync-s1");
  await login(page, u);
  await page.goto("/bank-sync");
  await page.getByRole("button", { name: "Create sync key" }).click();
  const key = (await page.getByTestId("sync-key-value").textContent())!.trim();
  expect(key).toMatch(/^bsk_[0-9a-f]{64}$/);

  const text = `Số dư TK VCB 1030xxx807 -5,100,000 VND lúc 08-12-2026 11:08:38. ND: "an trua" & cafe ${Date.now()}`;
  const res = await send(key, new URLSearchParams({ app: "Vietcombank", title: "", text }).toString());
  expect(res.status).toBe(200);

  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByTestId("raw-list")).toContainText(text);
  await expect(page.getByTestId("raw-list")).toContainText("Received");

  // Tạo khóa mới (bấm 2 lần để xác nhận) thì khóa cũ hết tác dụng.
  await page.getByRole("button", { name: "Create new key" }).click();
  await page.getByRole("button", { name: /Click again/ }).click();
  await expect(page.getByTestId("sync-key-value")).not.toHaveText(key);
  expect((await send(key, new URLSearchParams({ app: "VCB", text: "x" }).toString())).status).toBe(401);
});

test("N2: khóa sai hoặc thiếu bị từ chối, không lưu gì", async () => {
  const app = `n2-${Date.now()}`;
  const body = new URLSearchParams({ app, text: "x" }).toString();
  expect((await send(null, body)).status).toBe(401);
  expect((await send("bsk_" + "0".repeat(64), body)).status).toBe(401);
  const { count } = await admin.from("raw_notifications").select("id", { count: "exact", head: true }).eq("app", app);
  expect(count).toBe(0);
});

test("S1: body JSON vỡ vẫn được lưu nguyên văn kèm lý do (không mất thông báo)", async () => {
  const u = await newUser("sync-bad");
  const c = await userClient(u);
  const { data: key } = await c.rpc("rotate_sync_key");
  const raw = `{"app":"VCB","text":"ND: "an trua" ${Date.now()}"}`;
  expect((await send(key, raw, "application/json")).status).toBe(400);
  const { data } = await c.from("raw_notifications").select("text, status, reason");
  expect(data).toEqual([{ text: raw, status: "unparsed", reason: "invalid_body" }]);
});

test("N7: tài khoản khác không thấy thông báo, không thấy khóa", async () => {
  const a = await newUser("sync-a");
  const b = await newUser("sync-b");
  const ca = await userClient(a);
  const cb = await userClient(b);
  const { data: key } = await ca.rpc("rotate_sync_key");
  expect((await send(key, new URLSearchParams({ app: "MoMo", text: "A only" }).toString())).status).toBe(200);
  expect((await ca.from("raw_notifications").select("id")).data).toHaveLength(1);
  expect((await cb.from("raw_notifications").select("id")).data).toHaveLength(0);
  expect((await cb.from("sync_keys").select("user_id")).data).toHaveLength(0);
});
