// Tiện ích cho E2E các luồng tiền (M3). Chỉ chạy với Supabase LOCAL (getLocalSupabase tự chặn URL khác localhost).
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";
import { expect } from "./fixtures";
import { TEST_EMAIL_DOMAIN, getLocalSupabase } from "./local-env";

const local = getLocalSupabase();

export const functionsUrl = `${local.url}/functions/v1`;

export const admin: SupabaseClient = createClient(local.url, local.serviceRoleKey, { auth: { persistSession: false } });

export interface TestUser {
  id: string;
  email: string;
  password: string;
}

/** Mỗi test một user riêng, để chạy song song mobile/PC không đụng dữ liệu của nhau. */
export async function newUser(prefix: string): Promise<TestUser> {
  const email = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${TEST_EMAIL_DOMAIN}`;
  const password = "e2e-password-123";
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw error || new Error("createUser failed");
  return { id: data.user.id, email, password };
}

/** Client đăng nhập bằng chính user test (RLS áp dụng), dùng để dựng dữ liệu nền qua các hàm DB. */
export async function userClient(u: TestUser): Promise<SupabaseClient> {
  const c = createClient(local.url, local.anonKey, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email: u.email, password: u.password });
  if (error) throw error;
  return c;
}

export async function login(page: Page, u: TestUser) {
  await page.goto("/login");
  await page.getByPlaceholder("name@example.com").fill(u.email);
  await page.getByPlaceholder("••••••••").first().fill(u.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 30_000 });
}

export async function balanceOf(userId: string, walletName: string): Promise<number> {
  const { data, error } = await admin.from("wallets").select("balance").eq("user_id", userId).eq("name", walletName).single();
  if (error) throw error;
  return Number(data.balance);
}

/** Chờ số dư trong DB đạt giá trị kỳ vọng (lưu là bất đồng bộ phía giao diện). */
export async function expectBalance(userId: string, walletName: string, expected: number) {
  await expect.poll(() => balanceOf(userId, walletName), { timeout: 15_000, message: `balance of ${walletName}` }).toBe(expected);
}

/** N1: số dư mọi ví của user = tổng ảnh hưởng các giao dịch (không có tiền "từ trên trời rơi xuống"). */
export async function expectLedgerConsistent(userId: string) {
  const { data: wallets } = await admin.from("wallets").select("id, name, balance").eq("user_id", userId);
  const { data: txs } = await admin.from("transactions").select("type, amount, direction, wallet_id, to_wallet_id").eq("user_id", userId);
  for (const w of wallets || []) {
    let sum = 0;
    for (const t of txs || []) {
      const amt = Number(t.amount);
      if (t.wallet_id === w.id) {
        if (t.type === "INCOME" || t.type === "DEBT_BORROWED") sum += amt;
        else if (t.type === "EXPENSE" || t.type === "DEBT_LENT" || t.type === "TRANSFER") sum -= amt;
        else sum += (t.direction ?? 0) * amt;
      }
      if (t.type === "TRANSFER" && t.to_wallet_id === w.id) sum += amt;
    }
    expect(sum, `ledger of ${w.name}`).toBe(Number(w.balance));
  }
}

/** Mở form "Add Transaction" và điền các trường chung. */
export async function openTxForm(page: Page, typeLabel: string) {
  await page.getByTestId("add-tx").click();
  await page.getByTestId("tx-type").click();
  await page.getByRole("button", { name: typeLabel, exact: true }).last().click(); // mục trong danh sách (nút mở cũng mang cùng nhãn)
}

export async function fillAmountAndDescription(page: Page, amount: string, description: string) {
  await page.locator("#tx-amount").fill(amount);
  await page.locator('input[name="description"]').fill(description);
}

export async function saveTxForm(page: Page) {
  await page.getByTestId("tx-save").click();
}
