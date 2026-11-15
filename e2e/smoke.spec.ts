// Kiểm tra khói: đăng nhập được và vào được Dashboard (Supabase local).
import { expect, test } from "./fixtures";
import { E2E_USER } from "./local-env";

test("đăng nhập và thấy Dashboard", async ({ page }) => {
  await page.goto("/login");
  await page.getByPlaceholder("name@example.com").fill(E2E_USER.email);
  await page.getByPlaceholder("••••••••").first().fill(E2E_USER.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
  await expect(page.getByText("Net Worth", { exact: true })).toBeVisible();
});

test("chưa đăng nhập vào /dashboard thì bị chuyển về /login", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});
