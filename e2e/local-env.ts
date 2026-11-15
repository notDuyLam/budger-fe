// Lấy thông tin Supabase LOCAL cho E2E. Tuyệt đối không cho E2E chạy vào production.
import { execSync } from "node:child_process";

export interface LocalSupabase {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

export function getLocalSupabase(): LocalSupabase {
  let out: string;
  try {
    out = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
  } catch {
    throw new Error("Supabase local chưa chạy. Hãy chạy `npx supabase start` trước khi chạy E2E.");
  }
  const vars: Record<string, string> = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) vars[m[1]] = m[2];
  }
  const url = vars.API_URL;
  if (!url || !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) {
    throw new Error(`E2E chỉ được chạy với Supabase local, nhận được URL: ${url}`);
  }
  // Thiếu key thì Next sẽ lấy key production từ .env.local, nên phải dừng ngay.
  if (!vars.ANON_KEY || !vars.SERVICE_ROLE_KEY) {
    throw new Error("Không đọc được ANON_KEY/SERVICE_ROLE_KEY của Supabase local (CLI đổi tên biến?). Dừng để tránh dùng key production.");
  }
  return { url, anonKey: vars.ANON_KEY, serviceRoleKey: vars.SERVICE_ROLE_KEY };
}

export const E2E_USER = { email: "e2e@budger.local", password: "e2e-password-123" };
