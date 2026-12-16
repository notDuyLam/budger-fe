// Sắp xếp ví bằng kéo thả (2026-12-18). Kéo bằng bàn phím cho ổn định: cùng thư viện, cùng đường lưu.
import { expect, test } from "./fixtures";
import { admin, login, newUser, userClient } from "./money-helpers";

const CASH = "Ví tiền mặt";

test("Reorder: kéo Bank lên trước ví tiền mặt, lưu vào DB, tải lại vẫn đúng thứ tự", async ({ page }) => {
  const u = await newUser("worder");
  const c = await userClient(u);
  await c.rpc("create_wallet", { p_name: "Bank" });
  await c.rpc("create_wallet", { p_name: "Momo" });
  await login(page, u);
  await page.goto("/dashboard");

  const names = () => page.locator('[data-testid^="wallet-card-"]').evaluateAll(
    (els) => els.map((e) => e.getAttribute("data-testid")!.replace("wallet-card-", "")));
  await expect.poll(names).toEqual([CASH, "Bank", "Momo"]);

  await page.getByTestId("wallet-reorder-toggle").click();
  // Đang sắp xếp: chạm vào ví không mở form sửa.
  await page.getByTestId(`wallet-card-${CASH}`).click();
  await expect(page.getByText("Edit Account/Wallet")).toHaveCount(0);

  await page.getByTestId("wallet-drag-Bank").focus();
  // dnd-kit cần một nhịp giữa các phím (đo vị trí, chạy animation).
  for (const key of ["Space", "ArrowLeft", "Space"]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(300);
  }
  await expect.poll(names).toEqual(["Bank", CASH, "Momo"]);

  await expect.poll(async () => {
    const { data } = await admin.from("wallets").select("name, sort_order").eq("user_id", u.id).order("sort_order");
    return data?.map((w) => `${w.name}:${w.sort_order}`);
  }).toEqual(["Bank:1", `${CASH}:2`, "Momo:3"]);

  await page.getByTestId("wallet-reorder-toggle").click();
  await page.reload();
  await expect.poll(names).toEqual(["Bank", CASH, "Momo"]);
});

test("Reorder bằng chuột: kéo Momo thả vào chỗ ví tiền mặt", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "Kéo chuột chỉ có trên PC; điện thoại dùng giữ-rồi-kéo, Playwright không giả lập được");
  const u = await newUser("worder-mouse");
  const c = await userClient(u);
  await c.rpc("create_wallet", { p_name: "Bank" });
  await c.rpc("create_wallet", { p_name: "Momo" });
  await login(page, u);
  await page.goto("/dashboard");
  await page.getByTestId("wallet-reorder-toggle").click();

  const from = (await page.getByTestId("wallet-drag-Momo").boundingBox())!;
  const to = (await page.getByTestId(`wallet-drag-${CASH}`).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  await page.waitForTimeout(200);
  await page.mouse.up();

  await expect.poll(async () => {
    const { data } = await admin.from("wallets").select("name").eq("user_id", u.id).order("sort_order");
    return data?.map((w) => w.name);
  }).toEqual(["Momo", CASH, "Bank"]);
});
