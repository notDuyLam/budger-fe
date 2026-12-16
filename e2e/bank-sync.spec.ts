// Đồng bộ ngân hàng (spec: docs/product/features/bank-notification-sync.md). Edge function `notify` chỉ có trên staging.
import { expect, test } from "./fixtures";
import { isStaging } from "./local-env";
import { admin, balanceOf, expectBalance, expectLedgerConsistent, fillAmountAndDescription, functionsUrl, login, newUser, openTxForm, saveTxForm, userClient, type TestUser } from "./money-helpers";
import { SYNC_PRESETS } from "../src/lib/sync-presets";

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
  await expect(page.getByTestId("raw-list")).toContainText("Unparsed"); // chưa có mẫu nào (S2)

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

// ---------------- S2: ghi tiền từ thông báo ----------------
const VCB_OUT = SYNC_PRESETS.find((p) => p.label === "VCB: money out")!;
const VCB_IN = SYNC_PRESETS.find((p) => p.label === "VCB: money in")!;
const MOMO_IN = SYNC_PRESETS.find((p) => p.label === "MoMo: received (other)")!;
const fmt = (n: number) => n.toLocaleString("en-US");
const vcb = (sign: "+" | "-", amount: number, balance: number, ref: string) =>
  `Thông báo VCB Số dư TK VCB 1030xxx807 ${sign}${fmt(amount)} VND lúc 15-12-2026 10:00:00. Số dư ${fmt(balance)} VND. Ref ${ref} test merchant`;
const plain = (key: string, app: string, text: string) =>
  fetch(`${functionsUrl}/notify?app=${encodeURIComponent(app)}`, {
    method: "POST",
    headers: { "Content-Type": "text/plain; charset=utf-8", "x-sync-key": key },
    body: text,
  });

/** User có khóa, ví VCB (và MoMo) với số dư ban đầu, mẫu có sẵn VCB/MoMo gắn ví. */
async function setup(prefix: string, opts: { vcb?: number; momo?: number; walletOnTemplate?: boolean } = {}) {
  const u = await newUser(prefix);
  const c = await userClient(u);
  const { data: key } = await c.rpc("rotate_sync_key");
  const { data: vcbId } = await c.rpc("create_wallet", { p_name: "VCB", p_initial_balance: opts.vcb ?? 100_000 });
  const { data: momoId } = await c.rpc("create_wallet", { p_name: "MoMo", p_initial_balance: opts.momo ?? 0 });
  const w = opts.walletOnTemplate === false ? null : vcbId;
  const { error } = await c.from("parser_templates").insert([
    { app: VCB_OUT.app, template: VCB_OUT.template, type: "expense", wallet_id: w },
    { app: VCB_IN.app, template: VCB_IN.template, type: "income", wallet_id: w },
    { app: MOMO_IN.app, template: MOMO_IN.template, type: "income", wallet_id: momoId },
  ]);
  expect(error).toBeNull();
  return { u, c, key: key as string, vcbId: vcbId as string, momoId: momoId as string };
}
const rawOf = async (u: TestUser) =>
  (await admin.from("raw_notifications").select("status, reason, balance_diff, transaction_id").eq("user_id", u.id).order("received_at")).data ?? [];

test("N3: thông báo chi 20k ghi đúng 1 dòng Synced, ví giảm đúng 20.000, khớp số dư ngân hàng", async () => {
  const { u, key } = await setup("s2-n3");
  const res = await plain(key, "VCB Digibank", vcb("-", 20_000, 80_000, `N3${Date.now()}`));
  expect(await res.json()).toMatchObject({ status: "created" });
  expect(await balanceOf(u.id, "VCB")).toBe(80_000);
  const { data: txs } = await admin.from("transactions").select("type, amount, source, description").eq("user_id", u.id).eq("source", "notification");
  expect(txs).toEqual([{ type: "EXPENSE", amount: 20_000, source: "notification", description: "test merchant" }]);
  expect(await rawOf(u)).toMatchObject([{ status: "created", balance_diff: 0 }]);
  await expectLedgerConsistent(u.id);
});

test("N4: điện thoại gửi lặp (cả gửi cùng lúc) vẫn chỉ ghi 1 lần", async () => {
  const { u, key } = await setup("s2-n4");
  const text = vcb("-", 20_000, 80_000, `N4${Date.now()}`);
  const results = await Promise.all([1, 2, 3].map(() => plain(key, "VCB Digibank", text).then((r) => r.json())));
  expect(results.map((r) => r.status).sort()).toEqual(["created", "duplicate", "duplicate"]);
  expect(await plain(key, "VCB Digibank", text).then((r) => r.json())).toMatchObject({ status: "duplicate" });
  expect(await balanceOf(u.id, "VCB")).toBe(80_000);
});

test("N5: đã tự ghi 20k thì thông báo ngân hàng chỉ đánh dấu khớp, không ghi thêm", async () => {
  const { u, c, key, vcbId } = await setup("s2-n5");
  const { error } = await c.rpc("save_transaction", { p_rows: [{ type: "EXPENSE", amount: 20_000, wallet_id: vcbId, description: "bánh mì" }] });
  expect(error).toBeNull();
  expect(await plain(key, "VCB Digibank", vcb("-", 20_000, 80_000, `N5${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "matched" });
  expect(await balanceOf(u.id, "VCB")).toBe(80_000);
  const { data: txs } = await admin.from("transactions").select("source, bank_matched_at").eq("user_id", u.id).eq("type", "EXPENSE");
  expect(txs).toHaveLength(1);
  expect(txs![0].bank_matched_at).not.toBeNull();
  // Lần chi 20k thứ hai (khác mã GD) không còn dòng tự ghi để khớp: ghi mới.
  expect(await plain(key, "VCB Digibank", vcb("-", 20_000, 60_000, `N5b${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "created" });
  expect(await balanceOf(u.id, "VCB")).toBe(60_000);
});

test("Chuyển ví tự ghi VCB → MoMo: thông báo 2 phía đều khớp, không ghi thêm tiền", async () => {
  const { u, c, key, vcbId, momoId } = await setup("s2-tr");
  const { error } = await c.rpc("save_transaction", { p_rows: [{ type: "TRANSFER", amount: 6_300, wallet_id: vcbId, to_wallet_id: momoId, description: "nạp MoMo" }] });
  expect(error).toBeNull();
  expect(await plain(key, "VCB Digibank", vcb("-", 6_300, 93_700, `TR${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "matched" });
  expect(await plain(key, "MoMo", "Nhận tiền từ VCB Số tiền: 6.300 đ về Ví MoMo.").then((r) => r.json())).toMatchObject({ status: "matched" });
  expect(await balanceOf(u.id, "VCB")).toBe(93_700);
  expect(await balanceOf(u.id, "MoMo")).toBe(6_300);
});

test("N6: mẫu chưa gắn ví thì vào Unparsed, số dư không đổi", async () => {
  const { u, key } = await setup("s2-n6", { walletOnTemplate: false });
  expect(await plain(key, "VCB Digibank", vcb("-", 20_000, 80_000, `N6${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "unparsed" });
  expect(await balanceOf(u.id, "VCB")).toBe(100_000);
  expect(await rawOf(u)).toMatchObject([{ status: "unparsed", reason: "template has no wallet" }]);
});

test("N9: 2 thông báo giống hệt nằm ở Unparsed, lưu mẫu rồi xử lý lại: chỉ 1 dòng tiền", async ({ request }) => {
  const u = await newUser("s2-n9");
  const c = await userClient(u);
  const { data: key } = await c.rpc("rotate_sync_key");
  const { data: vcbId } = await c.rpc("create_wallet", { p_name: "VCB", p_initial_balance: 100_000 });
  const text = vcb("-", 20_000, 80_000, `N9${Date.now()}`);
  for (let i = 0; i < 2; i++) expect(await plain(key, "VCB Digibank", text).then((r) => r.json())).toMatchObject({ status: "unparsed" });
  await c.from("parser_templates").insert({ app: VCB_OUT.app, template: VCB_OUT.template, type: "expense", wallet_id: vcbId });

  const token = (await c.auth.getSession()).data.session!.access_token;
  expect((await request.post("/api/bank-sync/reprocess")).status()).toBe(401);
  const res = await request.post("/api/bank-sync/reprocess", { headers: { Authorization: `Bearer ${token}` } });
  expect(await res.json()).toEqual({ counts: { created: 1, duplicate: 1 }, next: null });
  expect(await balanceOf(u.id, "VCB")).toBe(80_000);
});

test("BUG-040: xử lý lại theo đợt, gọi tiếp với ?after= chỉ lấy các thông báo nhận sau mốc đó", async ({ request }) => {
  const u = await newUser("s2-b040");
  const c = await userClient(u);
  const { data: key } = await c.rpc("rotate_sync_key");
  for (const t of ["một", "hai"]) expect(await plain(key, "Zalo", `${t} ${Date.now()}`).then((r) => r.json())).toMatchObject({ status: "unparsed" });
  const { data: rows } = await c.from("raw_notifications").select("received_at").order("received_at");
  const headers = { Authorization: `Bearer ${(await c.auth.getSession()).data.session!.access_token}` };
  const call = (q: string) => request.post(`/api/bank-sync/reprocess${q}`, { headers });
  expect(await (await call(`?after=${encodeURIComponent(rows![0].received_at)}`)).json()).toEqual({ counts: { unparsed: 1 }, next: null });
  expect(await (await call("")).json()).toEqual({ counts: { unparsed: 2 }, next: null });
  expect((await call("?after=abc")).status()).toBe(400);
});

test("BUG-033: không xóa được thông báo đã ghi tiền (để chống trùng còn hiệu lực)", async () => {
  const { u, c, key } = await setup("s2-del");
  const { id } = await plain(key, "VCB Digibank", vcb("-", 20_000, 80_000, `DEL${Date.now()}`)).then((r) => r.json());
  const { data } = await c.from("raw_notifications").delete().eq("id", id).select("id");
  expect(data).toEqual([]);
  expect(await rawOf(u)).toHaveLength(1);
});

test("Giao diện: thêm mẫu có sẵn VCB, gắn ví, thông báo về thì hiện Synced", async ({ page }) => {
  const u = await newUser("s2-ui");
  const c = await userClient(u);
  const { data: key } = await c.rpc("rotate_sync_key");
  await c.rpc("create_wallet", { p_name: "VCB", p_initial_balance: 100_000 });
  await login(page, u);
  await page.goto("/bank-sync");
  await page.getByTestId("preset-select").click();
  await page.getByRole("button", { name: "VCB: money out" }).click();
  await page.getByTestId("tpl-wallet").click();
  await page.getByRole("button", { name: /^VCB/ }).last().click();
  await page.getByRole("button", { name: "Save template" }).click();
  await expect(page.getByTestId("tpl-list")).toContainText("expense → VCB");

  const text = vcb("-", 20_000, 80_000, `UI${Date.now()}`);
  expect(await plain(key, "VCB Digibank", text).then((r) => r.json())).toMatchObject({ status: "created" });
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByTestId("raw-list")).toContainText("Synced");
  expect(await balanceOf(u.id, "VCB")).toBe(80_000);
});

test("Review S2 #2: xử lý lại thông báo cũ so số dư tại thời điểm đó, không báo lệch sai", async ({ request }) => {
  const u = await newUser("s2-diff");
  const c = await userClient(u);
  const { data: key } = await c.rpc("rotate_sync_key");
  const { data: vcbId } = await c.rpc("create_wallet", { p_name: "VCB", p_initial_balance: 100_000 });
  // Thông báo chi 20k (ngân hàng báo còn 80k) về khi chưa có mẫu; sau đó anh tự ghi một khoản 10k khác.
  expect(await plain(key, "VCB Digibank", vcb("-", 20_000, 80_000, `DIFF${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "unparsed" });
  await c.rpc("save_transaction", { p_rows: [{ type: "EXPENSE", amount: 10_000, wallet_id: vcbId, description: "khác" }] });
  await c.from("parser_templates").insert({ app: VCB_OUT.app, template: VCB_OUT.template, type: "expense", wallet_id: vcbId });
  const token = (await c.auth.getSession()).data.session!.access_token;
  await request.post("/api/bank-sync/reprocess", { headers: { Authorization: `Bearer ${token}` } });
  expect(await rawOf(u)).toMatchObject([{ status: "created", balance_diff: 0 }]);
  expect(await balanceOf(u.id, "VCB")).toBe(70_000);
});

// ---------------- Q39–Q41: hỏi trùng khi ghi tay, thẻ tóm tắt Dashboard ----------------
test("Q39: ngân hàng đã ghi 45k, ghi tay lại thì hỏi; chọn cập nhật thì không trừ 2 lần, chọn ghi mới thì trừ thêm", async ({ page }) => {
  const { u, key } = await setup("q39", { vcb: 100_000 });
  expect(await plain(key, "VCB Digibank", vcb("-", 45_000, 55_000, `Q39${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "created" });
  await login(page, u);
  await page.goto("/transactions");

  const addCoffee = async () => {
    await openTxForm(page, "Expense");
    await page.getByTestId("tx-wallet").click();
    await page.getByRole("button", { name: /^VCB/ }).last().click();
    await fillAmountAndDescription(page, "45000", "Cà phê");
    await saveTxForm(page);
    await expect(page.getByTestId("twin-confirm")).toBeVisible();
  };

  await addCoffee();
  await page.getByTestId("twin-update").click();
  await expect.poll(async () => (await admin.from("transactions").select("description").eq("user_id", u.id).eq("type", "EXPENSE")).data)
    .toEqual([{ description: "Cà phê" }]);
  expect(await balanceOf(u.id, "VCB")).toBe(55_000);
  await expect.poll(async () => (await admin.from("raw_notifications").select("reviewed_at").eq("user_id", u.id).single()).data?.reviewed_at)
    .not.toBeNull(); // thẻ Dashboard không hiện lại khoản này

  await addCoffee(); // khoản 45k thứ hai, thật sự là mua thêm
  await page.getByTestId("twin-new").click();
  await expectBalance(u.id, "VCB", 10_000);
  await expectLedgerConsistent(u.id);
});

test("Q40/Q41: thẻ Dashboard liệt kê khoản ngân hàng đã ghi, chọn danh mục tại chỗ, Done thì không hiện lại", async ({ page }) => {
  const { u, c, key } = await setup("q40", { vcb: 100_000 });
  const { data: cat } = await c.from("categories").insert({ user_id: u.id, name: `Cafe${Date.now()}`, type: "EXPENSE" }).select("id, name").single();
  expect(await plain(key, "VCB Digibank", vcb("-", 30_000, 70_000, `Q40a${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "created" });
  expect(await plain(key, "VCB Digibank", vcb("+", 5_000, 75_000, `Q40b${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "created" });
  expect((await plain(key, "Zalo", "không khớp mẫu nào")).status).toBe(200);

  await login(page, u);
  const card = page.getByTestId("sync-summary");
  await expect(card).toContainText("The bank recorded 2 transactions");
  await expect(card).toContainText("1 notification could not be read");
  await expect(page.getByTestId("sync-badge")).toHaveText("3");

  // Done khi còn khoản chưa phân loại: nhắc một lần, không chặn.
  await page.getByTestId("sync-summary-done").click();
  await expect(page.getByTestId("sync-summary-warn")).toContainText("2 still without a category");

  // Chọn danh mục cho khoản chi 30k (danh sách chỉ có danh mục chi).
  await page.getByTestId("sync-summary-list").locator("li", { hasText: "30,000" }).getByTestId("sync-summary-category").click();
  await page.getByRole("button", { name: cat!.name }).last().click();
  await expect.poll(async () => (await admin.from("transactions").select("category_id").eq("user_id", u.id).eq("amount", 30_000).single()).data?.category_id)
    .toBe(cat!.id);
  expect(await balanceOf(u.id, "VCB")).toBe(75_000); // đổi danh mục không đổi tiền

  await page.getByTestId("sync-summary-done").click();
  await expect(card).not.toContainText("The bank recorded");
  await page.reload();
  await expect(page.getByTestId("sync-summary")).toContainText("1 notification could not be read"); // chỉ còn dòng Unparsed
  await expect(page.getByTestId("sync-summary")).not.toContainText("The bank recorded");
  await expectLedgerConsistent(u.id);
});

// ---------------- S3: đối soát số dư (Q33) và ví âm (Q5) ----------------
test("N8: ngân hàng báo số dư khác Budger thì Dashboard báo đúng ví, đúng số chênh; Fix mở sẵn số dư ngân hàng", async ({ page }) => {
  const { u, key } = await setup("s3-n8", { vcb: 100_000 });
  // Budger còn 80.000 nhưng ngân hàng báo 75.000: Budger cao hơn 5.000 (thiếu một khoản chi).
  expect(await plain(key, "VCB Digibank", vcb("-", 20_000, 75_000, `N8${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "created" });
  await login(page, u);
  const alert = page.getByTestId("sync-balance-alert");
  await expect(alert).toContainText("VCB");
  await expect(alert).toContainText("Budger shows 80,000 ₫, the bank says 75,000 ₫");

  await page.getByTestId("sync-balance-fix").click();
  await expect(page.locator("#edit-wallet-balance")).toHaveValue("75.000");
  expect(await balanceOf(u.id, "VCB")).toBe(80_000); // chưa lưu thì chưa đổi gì (Q33: không tự sửa)
  await page.getByTestId("wallet-save").click();
  await expectBalance(u.id, "VCB", 75_000);
  await expect(page.getByTestId("sync-balance-alert")).toHaveCount(0);
  const { data: adj } = await admin.from("transactions").select("amount, note").eq("user_id", u.id).eq("type", "ADJUSTMENT").eq("note", "Match bank balance");
  expect(adj).toEqual([{ amount: 5000, note: "Match bank balance" }]);

  // Thông báo sau đó khớp số dư mới: không cảnh báo lại.
  expect(await plain(key, "VCB Digibank", vcb("-", 10_000, 65_000, `N8b${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "created" });
  await page.reload();
  await expect(page.getByTestId("sync-summary")).toBeVisible();
  await expect(page.getByTestId("sync-balance-alert")).toHaveCount(0);
  await expectLedgerConsistent(u.id);
});

test("Reviewer S3 #1: ghi bù khoản bị thiếu thì hết cảnh báo, không gợi ý sửa sai", async ({ page }) => {
  const { u, c, key, vcbId } = await setup("s3-fill", { vcb: 100_000 });
  expect(await plain(key, "VCB Digibank", vcb("-", 20_000, 75_000, `F${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "created" });
  await login(page, u);
  await expect(page.getByTestId("sync-balance-alert")).toHaveCount(1);
  // Anh nhớ ra khoản chi 5k bị quên và ghi tay: ví khớp ngân hàng (75k).
  const { error } = await c.rpc("save_transaction", { p_rows: [{ type: "EXPENSE", amount: 5_000, wallet_id: vcbId, description: "quên ghi" }] });
  expect(error).toBeNull();
  await page.reload();
  await expect(page.getByTestId("sync-summary")).toBeVisible();
  await expect(page.getByTestId("sync-balance-alert")).toHaveCount(0);
});

test("Thẻ tín dụng: lệch dư nợ báo theo dư nợ, Fix mở sẵn số dư = − dư nợ ngân hàng", async ({ page }) => {
  const u = await newUser("s3-cc");
  const c = await userClient(u);
  const { data: key } = await c.rpc("rotate_sync_key");
  const { data: hsbc } = await c.rpc("create_wallet", { p_name: "HSBC", p_initial_balance: -1_000_000, p_is_credit_card: true });
  const preset = SYNC_PRESETS.find((p) => p.label === "HSBC credit card: spend")!;
  await c.from("parser_templates").insert({ app: preset.app, template: preset.template, type: "expense", wallet_id: hsbc });
  // Budger: dư nợ 1.000.000 + 9.000 = 1.009.000; ngân hàng báo dư nợ 1.200.000.
  const text = `Giao dịch thẻ tín dụng Thẻ tín dụng X3691 đã thực hiện giao dịch VND9,000 tại Grab ${Date.now()} ngày 06/12/2026. Dư nợ hiện tại trên thẻ là VND1,200,000 và hạn mức khả dụng là VND12,838,061`;
  expect(await plain(key, "HSBC VN", text).then((r) => r.json())).toMatchObject({ status: "created" });
  await login(page, u);
  await expect(page.getByTestId("sync-balance-alert")).toContainText("Budger shows debt 1,009,000 ₫, the bank says debt 1,200,000 ₫");
  await page.getByTestId("sync-balance-fix").click();
  await expect(page.locator("#edit-wallet-balance")).toHaveValue("-1.200.000");
});

test("Q5: đồng bộ ghi khoản chi làm ví thường âm thì Dashboard cảnh báo ví đó", async ({ page }) => {
  const { u, key } = await setup("s3-neg", { vcb: 10_000 });
  expect(await plain(key, "VCB Digibank", vcb("-", 30_000, 0, `NEG${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "created" });
  expect(await balanceOf(u.id, "VCB")).toBe(-20_000);
  await login(page, u);
  await expect(page.getByTestId("sync-negative-alert")).toContainText("VCB is below zero (-20,000 ₫)");
});

// ---------------- Sửa lỗi cuối: BUG-037, BUG-041 ----------------
test("BUG-037: quá 60 thông báo/phút cho một tài khoản thì từ chối (429), không lưu", async () => {
  const u = await newUser("b037");
  const c = await userClient(u);
  const { data: key } = await c.rpc("rotate_sync_key");
  const rows = Array.from({ length: 60 }, (_, i) => ({ user_id: u.id, app: "flood", text: `x${i}`, text_hash: `h${i}`, status: "ignored" }));
  expect((await admin.from("raw_notifications").insert(rows)).error).toBeNull();
  const res = await plain(key as string, "VCB Digibank", "thêm một cái");
  expect(res.status).toBe(429);
  const { count } = await admin.from("raw_notifications").select("id", { count: "exact", head: true }).eq("user_id", u.id);
  expect(count).toBe(60);
});

test("BUG-041: ngân hàng ghi cùng khoản ĐÚNG LÚC anh lưu tay thì hỏi sau khi lưu; chọn bỏ dòng của mình thì chỉ trừ 1 lần", async ({ page }) => {
  const { u, key } = await setup("b041", { vcb: 100_000 });
  await login(page, u);
  await page.goto("/transactions");
  // Lần kiểm trùng đầu tiên chưa thấy gì; ngay sau đó (trước khi anh lưu) thông báo ngân hàng tới.
  let fired = false;
  await page.route(/\/rest\/v1\/transactions\?.*source=eq\.notification/, async (route) => {
    const response = await route.fetch();
    if (!fired) {
      fired = true;
      expect(await plain(key, "VCB Digibank", vcb("-", 45_000, 55_000, `B041${Date.now()}`)).then((r) => r.json())).toMatchObject({ status: "created" });
    }
    await route.fulfill({ response });
  });
  await openTxForm(page, "Expense");
  await page.getByTestId("tx-wallet").click();
  await page.getByRole("button", { name: /^VCB/ }).last().click();
  await fillAmountAndDescription(page, "45000", "Cà phê");
  await saveTxForm(page);
  await expect(page.getByTestId("twin-confirm")).toContainText("The bank recorded this at the same time");
  expect(await balanceOf(u.id, "VCB")).toBe(10_000); // lúc này đang bị trừ 2 lần

  await page.getByTestId("twin-update").click();
  await expectBalance(u.id, "VCB", 55_000);
  await expect.poll(async () => (await admin.from("transactions").select("description, source").eq("user_id", u.id).eq("type", "EXPENSE")).data)
    .toEqual([{ description: "Cà phê", source: "notification" }]);
  await expectLedgerConsistent(u.id);
});
