// Test tái hiện bug trong docs/bugs/BUG-LIST.md. Bug chưa sửa thì đánh dấu test.fail(); sửa xong thì bỏ dòng đó.
import { expect, test } from "./fixtures";
import { admin, expectBalance, login, newUser, openTxForm, userClient } from "./money-helpers";

test("BUG-021: quay lại tab không làm form giao dịch đang mở đổi ví", async ({ page }) => {
  const u = await newUser("bug021");
  const c = await userClient(u);
  await c.rpc("create_wallet", { p_name: "Bank" });
  await login(page, u);

  await page.goto("/transactions");
  await openTxForm(page, "Expense");
  await page.getByTestId("tx-wallet").click();
  await page.getByRole("button", { name: /^Bank/ }).last().click();
  await expect(page.getByTestId("tx-wallet")).toContainText("Bank");

  // Tab hiện lại: Supabase nghe sự kiện này rồi phát SIGNED_IN (auth-js _onVisibilityChanged).
  // Trình duyệt phát sự kiện ở document và cho lan lên window (nơi auth-js gắn listener), nên phải bubbles.
  let walletReloads = 0;
  page.on("response", (r) => { if (r.url().includes("/rest/v1/wallets")) walletReloads++; });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange", { bubbles: true })));
  await page.waitForTimeout(3_000);

  await expect(page.getByTestId("tx-wallet")).toContainText("Bank");
  // Sau khi sửa: hoặc không tải lại, hoặc tải lại mà không đụng form. Dòng dưới chỉ để biết sự kiện đã tới app.
  test.info().annotations.push({ type: "wallet reloads after refocus", description: String(walletReloads) });
});

// ---------- BUG-010: luật xóa ví / đối tác (DB) ----------
test("BUG-010: ví đã có giao dịch thì không xóa được (báo dễ hiểu); ví chỉ có điều chỉnh số dư thì xóa được", async () => {
  const u = await newUser("bug010");
  const c = await userClient(u);
  const { data: used } = await c.rpc("create_wallet", { p_name: "Used", p_initial_balance: 100_000 });
  const { data: fresh } = await c.rpc("create_wallet", { p_name: "Fresh", p_initial_balance: 50_000 });
  const { error: saveErr } = await c.rpc("save_transaction", { p_rows: [{ type: "EXPENSE", amount: 10_000, wallet_id: used, description: "x" }] });
  expect(saveErr).toBeNull();

  const { error: delUsed } = await c.from("wallets").delete().eq("id", used);
  expect(delUsed?.message).toBe("WALLET_HAS_TRANSACTIONS");
  const { count: stillThere } = await admin.from("transactions").select("id", { count: "exact", head: true }).eq("wallet_id", used);
  expect(stillThere).toBe(2); // điều chỉnh ban đầu + khoản chi, không mất gì

  const { error: delFresh } = await c.from("wallets").delete().eq("id", fresh);
  expect(delFresh).toBeNull();

  // Đối tác đã có khoản nợ cũng không xóa được
  const cash = (await c.from("wallets").select("id").eq("name", "Ví tiền mặt").single()).data!.id;
  await c.rpc("adjust_wallet_balance", { p_wallet_id: cash, p_new_balance: 100_000 });
  await c.rpc("save_transaction", { p_rows: [{ type: "DEBT_LENT", amount: 20_000, wallet_id: cash, new_partner_name: "Huy", description: "x" }] });
  const { data: partner } = await c.from("debt_partners").select("id").eq("name", "Huy").single();
  const { error: delPartner } = await c.from("debt_partners").delete().eq("id", partner!.id);
  expect(delPartner?.message).toBe("PARTNER_HAS_TRANSACTIONS");
});

// ---------- BUG-015: lưu chống trùng (DB) ----------
test("BUG-015: gửi lại cùng mã lần lưu (cả khi gửi cùng lúc) chỉ ghi một lần; mã khác thì ghi mới", async () => {
  const u = await newUser("bug015");
  const c = await userClient(u);
  const cash = (await c.from("wallets").select("id").eq("name", "Ví tiền mặt").single()).data!.id;
  await c.rpc("adjust_wallet_balance", { p_wallet_id: cash, p_new_balance: 100_000 });
  const rows = [{ type: "EXPENSE", amount: 30_000, wallet_id: cash, description: "cafe" }];
  const rid = crypto.randomUUID();

  const [a, b] = await Promise.all([
    c.rpc("save_transaction", { p_rows: rows, p_request_id: rid }),
    c.rpc("save_transaction", { p_rows: rows, p_request_id: rid }),
  ]);
  const again = await c.rpc("save_transaction", { p_rows: rows, p_request_id: rid });
  expect(a.error).toBeNull();
  expect(b.error).toBeNull();
  expect(b.data).toEqual(a.data);
  expect(again.data).toEqual(a.data);
  await expectBalance(u.id, "Ví tiền mặt", 70_000);

  const other = await c.rpc("save_transaction", { p_rows: rows, p_request_id: crypto.randomUUID() });
  expect(other.error).toBeNull();
  await expectBalance(u.id, "Ví tiền mặt", 40_000);

  // Lần lỗi (thiếu tiền) không giữ mã: nạp tiền rồi gửi lại cùng mã thì lưu được
  const big = [{ type: "EXPENSE", amount: 90_000, wallet_id: cash, description: "big" }];
  const rid2 = crypto.randomUUID();
  const fail = await c.rpc("save_transaction", { p_rows: big, p_request_id: rid2 });
  expect(fail.error?.message).toBe("INSUFFICIENT_BALANCE");
  await c.rpc("adjust_wallet_balance", { p_wallet_id: cash, p_new_balance: 100_000 });
  const ok = await c.rpc("save_transaction", { p_rows: big, p_request_id: rid2 });
  expect(ok.error).toBeNull();
  await expectBalance(u.id, "Ví tiền mặt", 10_000);
});

// ---------- BUG-001, 008, 009: thẻ AI không đoán âm thầm ----------
test("BUG-001/008/009: ví đoán thì ghi (guessed) và đổi được; loại lạ thì khóa Lưu; danh mục lạ thì để trống", async ({ page }) => {
  const u = await newUser("bug001");
  const c = await userClient(u);
  await c.rpc("create_wallet", { p_name: "Bank", p_initial_balance: 500_000 });
  let reply: Record<string, unknown> = {};
  await page.route("**/api/chat", (route) => route.fulfill({ json: reply }));
  await login(page, u);
  await page.goto("/transactions?tab=ai");
  const ask = async (text: string, r: Record<string, unknown>) => {
    reply = { to_wallet: null, partner: null, note: null, due_date: null, repayment_direction: null, paid_on_behalf: false, ...r };
    await page.getByPlaceholder(/Type a transaction/).fill(text);
    await page.getByPlaceholder(/Type a transaction/).press("Enter");
  };

  // Ví đoán: đổi sang Bank trên thẻ rồi lưu → tiền trừ ở Bank; danh mục null → giao dịch không có danh mục
  await ask("cafe 30k", { type: "EXPENSE", amount: 30000, wallet: "Ví tiền mặt", wallet_guessed: true, category: null, description: "Cafe", error: null });
  await expect(page.getByTestId("ai-wallet-guessed")).toContainText("(guessed)");
  await page.getByTestId("ai-wallet-select").click();
  await page.getByRole("button", { name: "Bank", exact: true }).last().click();
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await expectBalance(u.id, "Bank", 470_000);
  const { data: tx } = await admin.from("transactions").select("category_id").eq("user_id", u.id).eq("type", "EXPENSE").single();
  expect(tx!.category_id).toBeNull();

  // Loại lạ: thẻ báo và nút Lưu bị khóa
  await ask("??? 50k", { type: "EXPENSE", amount: 50000, wallet: "Bank", wallet_guessed: false, category: null, description: "x",
    error: "I couldn't tell what kind of transaction this is." });
  await expect(page.getByText("I couldn't tell what kind of transaction this is.").last()).toBeVisible();
  await expect(page.getByRole("button", { name: "Save", exact: true }).last()).toBeDisabled();
});
