// M4: tiêu chí A1-A5 (docs/product/features/auth-account.md).
import { expect, test } from "./fixtures";
import { login, newUser, userClient } from "./money-helpers";

const fakeJwt = (exp: number) =>
  `${Buffer.from('{"alg":"HS256","typ":"JWT"}').toString("base64url")}.${Buffer.from(JSON.stringify({ sub: "x", exp })).toString("base64url")}.bad-signature`;

test("A1: gọi API không có token thì nhận 401", async ({ request }) => {
  for (const path of ["/api/chat", "/api/suggest-icon"]) {
    const res = await request.post(path, { data: { message: "ăn trưa 30k", categoryName: "Food" } });
    expect(res.status(), path).toBe(401);
  }
});

test("A2: token giả hoặc hết hạn thì nhận 401", async ({ request }) => {
  for (const token of ["garbage", fakeJwt(Math.floor(Date.now() / 1000) + 3600), fakeJwt(1)]) {
    const res = await request.post("/api/chat", { data: { message: "x" }, headers: { Authorization: `Bearer ${token}` } });
    expect(res.status()).toBe(401);
  }
});

test("A3: vào /categories khi chưa đăng nhập thì về /login, đăng nhập xong quay lại /categories", async ({ page }) => {
  const u = await newUser("a3");
  await page.goto("/categories");
  await expect(page).toHaveURL(/\/login\?redirect=%2Fcategories$/);
  await page.getByPlaceholder("name@example.com").fill(u.email);
  await page.getByPlaceholder("••••••••").first().fill(u.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/categories$/, { timeout: 30_000 });
});

test("A3b: redirect ra ngoài app bị bỏ qua", async ({ page }) => {
  const u = await newUser("a3b");
  await page.goto("/login?redirect=//evil.example.com");
  await page.getByPlaceholder("name@example.com").fill(u.email);
  await page.getByPlaceholder("••••••••").first().fill(u.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/localhost:\d+\/dashboard$/, { timeout: 30_000 });
});

test("A4: đã đăng nhập thì các trang mở bình thường, API nhận token thật", async ({ page, request }) => {
  const u = await newUser("a4");
  await login(page, u);
  for (const path of ["/transactions", "/debts", "/categories", "/analytics", "/dashboard"]) {
    await page.goto(path);
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
  const c = await userClient(u);
  const { data } = await c.auth.getSession();
  // Thiếu nội dung câu chat: qua được bước xác thực thì nhận 400 (không gọi Gemini, không tốn quota).
  const res = await request.post("/api/chat", { data: {}, headers: { Authorization: `Bearer ${data.session!.access_token}` } });
  expect(res.status()).toBe(400);
});

test("A5: access token trong cookie đã hết hạn nhưng phiên còn làm mới được thì vẫn về đúng trang cũ", async ({ page, context }) => {
  const u = await newUser("a5");
  await login(page, u);
  const url = new URL(page.url());
  // Giả lập quay lại sau thời gian dài: cookie mang token đã hết hạn, phiên trong trình duyệt vẫn còn.
  await context.addCookies([{ name: "sb-access-token", value: fakeJwt(1), domain: url.hostname, path: "/" }]);
  await page.goto("/categories");
  await expect(page).toHaveURL(/\/categories$/, { timeout: 30_000 });
});
