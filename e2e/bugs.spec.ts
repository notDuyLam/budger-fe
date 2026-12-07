// Test tái hiện bug trong docs/bugs/BUG-LIST.md. Bug chưa sửa thì đánh dấu test.fail(); sửa xong thì bỏ dòng đó.
import { expect, test } from "./fixtures";
import { login, newUser, openTxForm, userClient } from "./money-helpers";

test("BUG-021: quay lại tab không làm form giao dịch đang mở đổi ví", async ({ page }) => {
  test.fail(true, "BUG-021 chưa sửa");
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
