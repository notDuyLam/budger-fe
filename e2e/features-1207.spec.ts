// Yêu cầu của người dùng ngày 2026-12-07: hỏi lại giao dịch lớn, thẻ AI theo theme, lỗi AI dễ hiểu, nhắc cập nhật ví sinh lời.
import { expect, test } from "./fixtures";
import { admin, expectBalance, fillAmountAndDescription, login, newUser, openTxForm, saveTxForm, userClient } from "./money-helpers";

const CASH = "Ví tiền mặt";

async function withCash(prefix: string, balance: number) {
  const u = await newUser(prefix);
  const c = await userClient(u);
  const { data: w } = await c.from("wallets").select("id").eq("name", CASH).single();
  await c.rpc("adjust_wallet_balance", { p_wallet_id: w!.id, p_new_balance: balance });
  return { u, c, cashId: w!.id as string };
}

test("Giao dịch trên 5 triệu: hỏi lại; 'No' thì không lưu, 'Yes' thì lưu", async ({ page }) => {
  const { u } = await withCash("large", 20_000_000);
  await login(page, u);
  await page.goto("/transactions");

  await openTxForm(page, "Expense");
  await fillAmountAndDescription(page, "6000000", "Laptop");
  await saveTxForm(page);
  await expect(page.getByTestId("large-tx-confirm")).toContainText("6,000,000");
  await page.getByRole("button", { name: "No, go back" }).click();
  await expect(page.getByTestId("large-tx-confirm")).toHaveCount(0);
  await page.waitForTimeout(1_000);
  await expectBalance(u.id, CASH, 20_000_000);

  await saveTxForm(page); // form vẫn mở, bấm Lưu lại
  await page.getByTestId("large-tx-yes").click();
  await expectBalance(u.id, CASH, 14_000_000);
});

test("Chuyển ví trên 5 triệu và giao dịch đúng 5 triệu thì không hỏi", async ({ page }) => {
  const { u, c } = await withCash("large-skip", 20_000_000);
  await c.rpc("create_wallet", { p_name: "Bank" });
  await login(page, u);
  await page.goto("/transactions");

  await openTxForm(page, "Transfer");
  await fillAmountAndDescription(page, "8000000", "Nạp Bank");
  await page.getByTestId("tx-to-wallet").click();
  await page.getByRole("button", { name: /^Bank/ }).last().click();
  await saveTxForm(page);
  await expectBalance(u.id, "Bank", 8_000_000);

  await openTxForm(page, "Expense");
  await fillAmountAndDescription(page, "5000000", "Đúng ngưỡng");
  await saveTxForm(page);
  await expectBalance(u.id, CASH, 7_000_000);
  await expect(page.getByTestId("large-tx-confirm")).toHaveCount(0);
});

test("Thẻ AI: số lớn thì hỏi lại; thẻ theo Light mode (không còn nền tối cố định)", async ({ page }) => {
  const { u } = await withCash("large-ai", 1_000_000);
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.route("**/api/chat", (route) => route.fulfill({ json: {
    type: "EXPENSE", amount: 100_000_000_000, wallet: CASH, to_wallet: null, category: null, description: "Thanh toán",
    partner: null, note: null, due_date: null, repayment_direction: null, paid_on_behalf: false,
  } }));
  await login(page, u);
  await page.goto("/transactions?tab=ai");
  await page.getByPlaceholder(/Type a transaction/).fill("thanh toán 100 tỷ");
  await page.getByPlaceholder(/Type a transaction/).press("Enter");

  const card = page.getByText("Confirm AI Extraction").locator("xpath=ancestor::div[contains(@class,'rounded-2xl')][1]");
  await expect(card).toBeVisible();
  const bg = await card.evaluate((el) => getComputedStyle(el).backgroundColor);
  // Trình duyệt có thể trả rgb(...), lab(L ...) hoặc oklch(L ...); quy về độ sáng 0..1.
  const n = bg.match(/[\d.]+/g)!.map(Number);
  const lightness = bg.startsWith("rgb") ? (n[0] + n[1] + n[2]) / 765 : n[0] > 1 ? n[0] / 100 : n[0];
  expect(lightness, `nền thẻ ${bg} phải sáng ở Light mode`).toBeGreaterThan(0.8);

  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await expect(page.getByTestId("large-tx-confirm")).toContainText("100,000,000,000");
  await page.getByRole("button", { name: "No, go back" }).click();
  await page.waitForTimeout(1_000);
  const { count } = await admin.from("transactions").select("id", { count: "exact", head: true }).eq("user_id", u.id).eq("type", "EXPENSE");
  expect(count).toBe(0);
});

test("Lỗi AI hiện câu dễ hiểu, không có chữ kỹ thuật", async ({ page }) => {
  const u = await newUser("ai-err");
  await page.route("**/api/chat", (route) => route.fulfill({ status: 500, json: { error: "HTTP 429: RESOURCE_EXHAUSTED", code: "BUSY" } }));
  await login(page, u);
  await page.goto("/transactions?tab=ai");
  await page.getByPlaceholder(/Type a transaction/).fill("cafe 30k");
  await page.getByPlaceholder(/Type a transaction/).press("Enter");
  await expect(page.getByText(/The AI is busy right now/)).toBeVisible();
  await expect(page.getByText(/RESOURCE_EXHAUSTED|❌/)).toHaveCount(0);

  await page.route("**/api/chat", (route) => route.fulfill({ status: 502, contentType: "text/html", body: "<html>Bad gateway</html>" }));
  await page.getByPlaceholder(/Type a transaction/).fill("cafe 40k");
  await page.getByPlaceholder(/Type a transaction/).press("Enter");
  await expect(page.getByText(/couldn't understand that/)).toBeVisible();
});

test("Ví sinh lời: quá 30 ngày chưa cập nhật số dư thì có nhắc; cập nhật xong thì hết nhắc", async ({ page }) => {
  const { u, c, cashId } = await withCash("interest", 1_000_000);
  const { error } = await c.from("wallets").update({ is_interest_bearing: true }).eq("id", cashId);
  expect(error).toBeNull();
  // Đẩy lần cập nhật số dư về 31 ngày trước (admin, chỉ để dựng tình huống).
  const old = new Date(Date.now() - 31 * 86_400_000).toISOString();
  await admin.from("transactions").update({ created_at: old }).eq("wallet_id", cashId).eq("type", "ADJUSTMENT");
  await admin.from("wallets").update({ created_at: old }).eq("id", cashId);

  await login(page, u);
  await expect(page.getByTestId(`wallet-sync-due-${CASH}`)).toBeVisible();

  await page.getByTestId(`wallet-card-${CASH}`).click();
  await expect(page.getByTestId("wallet-interest-toggle")).toBeChecked();
  await page.locator("#edit-wallet-balance").fill("1005000");
  await page.getByTestId("wallet-save").click();
  await expectBalance(u.id, CASH, 1_005_000);
  await expect(page.getByTestId(`wallet-sync-due-${CASH}`)).toHaveCount(0);
});

test("Nút 'Show hidden' trên màn hình chính: hiện số dư ví ẩn, bấm lại thì ẩn lại; tổng tài sản không đổi", async ({ page }) => {
  const { u, c, cashId } = await withCash("reveal", 1_234_000);
  const { error } = await c.from("wallets").update({ is_hidden: true }).eq("id", cashId);
  expect(error).toBeNull();

  await login(page, u);
  const card = page.getByTestId(`wallet-card-${CASH}`);
  const toggle = page.getByTestId("toggle-hidden-wallets");
  await expect(card).toContainText("••••••");
  await expect(card).not.toContainText("1,234,000");
  const netWorth = await page.getByText("Net Worth").locator("..").innerText();

  await toggle.click();
  await expect(card).toContainText("1,234,000");
  expect(await page.getByText("Net Worth").locator("..").innerText()).toBe(netWorth);

  await toggle.click();
  await expect(card).toContainText("••••••");
  await page.reload();
  await expect(page.getByTestId(`wallet-card-${CASH}`)).toContainText("••••••");
});
