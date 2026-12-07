// M3: các luồng tiền trên giao diện (roadmap M3). Số dư được so với kỳ vọng ở MỌI bước, đọc thẳng từ DB local.
import { expect, test } from "./fixtures";
import {
  admin,
  expectBalance,
  expectLedgerConsistent,
  fillAmountAndDescription,
  login,
  newUser,
  openTxForm,
  saveTxForm,
  userClient,
} from "./money-helpers";

const CASH = "Ví tiền mặt"; // ví mặc định tạo khi đăng ký

test("chi, chuyển ví, cho vay rồi trả 2 lần, điều chỉnh số dư, bị chặn khi chi quá số dư", async ({ page }) => {
  const u = await newUser("flows");
  const c = await userClient(u);
  await c.rpc("create_wallet", { p_name: "Bank" });
  await login(page, u);

  // 1. Điều chỉnh số dư ví trên Dashboard: 0 → 1.000.000, có ghi chú
  await page.getByTestId(`wallet-card-${CASH}`).click();
  await page.locator("#edit-wallet-balance").fill("1000000");
  await page.getByPlaceholder(/Adjustment note/).fill("Số dư thật");
  await page.getByTestId("wallet-save").click();
  await expectBalance(u.id, CASH, 1_000_000);
  const { data: adj } = await admin.from("transactions").select("type, direction, amount, note").eq("user_id", u.id).eq("type", "ADJUSTMENT");
  expect(adj).toEqual([{ type: "ADJUSTMENT", direction: 1, amount: 1000000, note: "Số dư thật" }]);

  // 2. Chi 200.000
  await page.goto("/transactions");
  await openTxForm(page, "Expense");
  await fillAmountAndDescription(page, "200000", "Đi chợ");
  await saveTxForm(page);
  await expectBalance(u.id, CASH, 800_000);

  // 3. Chuyển 300.000 sang Bank
  await openTxForm(page, "Transfer");
  await fillAmountAndDescription(page, "300000", "Nạp Bank");
  await page.getByTestId("tx-to-wallet").click();
  await page.getByRole("button", { name: /^Bank/ }).last().click();
  await saveTxForm(page);
  await expectBalance(u.id, CASH, 500_000);
  await expectBalance(u.id, "Bank", 300_000);

  // 4. Cho Lan (đối tác mới) vay 100.000
  await openTxForm(page, "Lent");
  await fillAmountAndDescription(page, "100000", "Cho Lan vay");
  await page.getByTestId("tx-partner").click();
  await page.getByRole("button", { name: "+ Add New Partner..." }).click();
  await page.locator('input[name="newPartnerName"]').fill("Lan");
  await saveTxForm(page);
  await expectBalance(u.id, CASH, 400_000);

  // 5. Lan trả 30.000 rồi 70.000 (khoản nợ được chọn sẵn là khoản cũ nhất)
  for (const [amount, expected] of [["30000", 430_000], ["70000", 500_000]] as const) {
    await openTxForm(page, "Repayment");
    await page.getByTestId("tx-partner").click();
    await page.getByRole("button", { name: "Lan", exact: true }).last().click();
    await expect(page.getByTestId("repay-debt-select")).toBeVisible();
    await fillAmountAndDescription(page, amount, "Lan trả nợ");
    await saveTxForm(page);
    await expectBalance(u.id, CASH, expected);
  }
  const { data: debt } = await admin.from("transactions").select("status").eq("user_id", u.id).eq("type", "DEBT_LENT").single();
  expect(debt?.status).toBe("COMPLETED");

  // 6. Chi quá số dư: DB từ chối, giao diện báo lỗi dễ hiểu, số dư không đổi
  await openTxForm(page, "Expense");
  await fillAmountAndDescription(page, "4999999", "Quá tay"); // dưới ngưỡng 5 triệu để không gặp hộp hỏi lại giao dịch lớn
  await saveTxForm(page);
  await expect(page.getByText(/doesn't have enough money/)).toBeVisible();
  await expectBalance(u.id, CASH, 500_000);

  // 7. Màn Nợ: khoản của Lan đã trả đủ
  await page.goto("/debts");
  await page.getByText("Lan", { exact: true }).first().click();
  await expect(page.getByText(/Paid/).first()).toBeVisible();

  await expectLedgerConsistent(u.id);
});

test("D8: AI 'Huy trả tôi 50k' chọn đúng khoản cho vay và đúng chiều (Gemini mock)", async ({ page }) => {
  const u = await newUser("d8");
  const c = await userClient(u);
  const { data: wallets } = await c.from("wallets").select("id").eq("name", CASH).single();
  await c.rpc("adjust_wallet_balance", { p_wallet_id: wallets!.id, p_new_balance: 1_000_000 });
  await c.rpc("save_transaction", { p_rows: [
    { type: "DEBT_BORROWED", amount: 200000, wallet_id: wallets!.id, new_partner_name: "Huy", description: "Vay Huy" },
    { type: "DEBT_LENT", amount: 100000, wallet_id: wallets!.id, new_partner_name: "Huy", description: "Cho Huy vay" },
  ] });
  await expectBalance(u.id, CASH, 1_100_000);

  await page.route("**/api/chat", (route) => route.fulfill({ json: {
    type: "DEBT_REPAYMENT", amount: 50000, wallet: CASH, to_wallet: null, category: null, description: "Huy trả nợ",
    partner: "Huy", note: null, due_date: null, repayment_direction: "THEY_PAY_ME", paid_on_behalf: false,
  } }));
  await login(page, u);
  await page.goto("/transactions?tab=ai");
  await page.getByPlaceholder(/Type a transaction/).fill("Huy trả tôi 50k");
  await page.getByPlaceholder(/Type a transaction/).press("Enter");

  const plan = page.getByTestId("repayment-plan");
  await expect(plan).toContainText("Cho Huy vay");
  await expect(plan).toContainText("Money in");
  await page.getByRole("button", { name: "Save", exact: true }).last().click();

  await expectBalance(u.id, CASH, 1_150_000);
  const { data: lent } = await admin.from("transactions").select("id, status").eq("user_id", u.id).eq("type", "DEBT_LENT").single();
  const { data: rep } = await admin.from("transactions").select("repays_transaction_id, direction").eq("user_id", u.id).eq("type", "DEBT_REPAYMENT").single();
  expect(rep).toEqual({ repays_transaction_id: lent!.id, direction: 1 });
  expect(lent!.status).toBe("PENDING");
  await expectLedgerConsistent(u.id);
});

test("Q21: AI 'nợ Bảo 30k tiền bánh mì' lưu chi tiêu + đi vay, ví không đổi (Gemini mock)", async ({ page }) => {
  const u = await newUser("q21");
  const c = await userClient(u);
  const { data: w } = await c.from("wallets").select("id").eq("name", CASH).single();
  await c.rpc("adjust_wallet_balance", { p_wallet_id: w!.id, p_new_balance: 10_000 });

  await page.route("**/api/chat", (route) => route.fulfill({ json: {
    type: "EXPENSE", amount: 30000, wallet: CASH, to_wallet: null, category: "Ăn uống", description: "Bánh mì",
    partner: "Bảo", note: null, due_date: null, repayment_direction: null, paid_on_behalf: true,
  } }));
  await login(page, u);
  await page.goto("/transactions?tab=ai");
  await page.getByPlaceholder(/Type a transaction/).fill("nợ Bảo 30k tiền bánh mì");
  await page.getByPlaceholder(/Type a transaction/).press("Enter");

  await expect(page.getByTestId("paid-on-behalf-line")).toContainText("Borrowed 30,000 VND from Bảo");
  await page.getByRole("button", { name: "Save", exact: true }).last().click();
  await page.getByRole("button", { name: "Yes, Create" }).click(); // đối tác mới do AI đoán: hỏi lại

  await expect.poll(async () => {
    const { data } = await admin.from("transactions").select("type").eq("user_id", u.id).in("type", ["EXPENSE", "DEBT_BORROWED"]);
    return (data || []).map((r) => r.type).sort().join(",");
  }, { timeout: 15_000 }).toBe("DEBT_BORROWED,EXPENSE");
  await expectBalance(u.id, CASH, 10_000);
  const { data: partners } = await admin.from("debt_partners").select("name").eq("user_id", u.id);
  expect(partners).toEqual([{ name: "Bảo" }]);
  await expectLedgerConsistent(u.id);
});

test("AI trả nợ khi không có khoản nợ nào: báo rõ và không cho lưu", async ({ page }) => {
  const u = await newUser("norepay");
  await page.route("**/api/chat", (route) => route.fulfill({ json: {
    type: "DEBT_REPAYMENT", amount: 50000, wallet: CASH, to_wallet: null, category: null, description: "Trả Nam",
    partner: "Nam", note: null, due_date: null, repayment_direction: "I_PAY_THEM", paid_on_behalf: false,
  } }));
  await login(page, u);
  await page.goto("/transactions?tab=ai");
  await page.getByPlaceholder(/Type a transaction/).fill("trả Nam 50k");
  await page.getByPlaceholder(/Type a transaction/).press("Enter");
  await expect(page.getByTestId("repayment-error")).toContainText(/No unpaid debts/);
  await expect(page.getByRole("button", { name: "Save", exact: true }).last()).toBeDisabled();
  const { count } = await admin.from("transactions").select("id", { count: "exact", head: true }).eq("user_id", u.id);
  expect(count).toBe(0);
});
