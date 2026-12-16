// Lấy thông tin Supabase cho E2E: LOCAL (Docker) hoặc STAGING (`E2E_TARGET=staging`, đọc `.env.staging`).
// Tuyệt đối không cho E2E chạy vào production.
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

export interface LocalSupabase {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
}

function readEnvFile(path: string): Record<string, string> {
  const vars: Record<string, string> = {};
  if (!existsSync(path)) return vars;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*"?(.*?)"?\s*$/);
    if (m) vars[m[1]] = m[2];
  }
  return vars;
}

export const isStaging = process.env.E2E_TARGET === "staging";

/** Project Supabase staging: phải khác hẳn project trong `.env.local` (production). */
function getStagingSupabase(): LocalSupabase {
  const st = readEnvFile(".env.staging");
  const url = st.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = st.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceRoleKey = st.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceRoleKey) {
    throw new Error("Thiếu NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY trong .env.staging");
  }
  // `.env.local` có thể đã được đổi sang staging để chạy dev, nên production phải ghi rõ trong PRODUCTION_SUPABASE_URL.
  const prodUrl = st.PRODUCTION_SUPABASE_URL;
  if (!prodUrl) {
    throw new Error("Thiếu PRODUCTION_SUPABASE_URL trong .env.staging (địa chỉ production, để E2E tự dừng nếu trùng). Dừng E2E.");
  }
  if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(prodUrl.trim())) {
    throw new Error("PRODUCTION_SUPABASE_URL không đúng dạng https://<20 ký tự>.supabase.co (gõ sai thì chốt chặn vô dụng). Dừng E2E.");
  }
  const host = (u: string) => new URL(u).host;
  if (host(prodUrl) === host(url)) {
    throw new Error("`.env.staging` đang trỏ vào production (trùng PRODUCTION_SUPABASE_URL). Dừng E2E.");
  }
  return { url, anonKey, serviceRoleKey };
}

/** Host được phép gọi từ trình duyệt trong E2E (null = chặn mọi *.supabase.co). */
export const allowedCloudHost = (): string | null => (isStaging ? new URL(getStagingSupabase().url).host : null);

export function getLocalSupabase(): LocalSupabase {
  if (isStaging) return getStagingSupabase();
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

// Mọi tài khoản test dùng đuôi này; teardown xóa hết sau mỗi lần chạy. Tài khoản thật không bao giờ dùng đuôi này
// (staging hiện cũng là DB chính, 2026-12-18).
export const TEST_EMAIL_DOMAIN = "@budger.local";
export const E2E_USER = { email: `e2e${TEST_EMAIL_DOMAIN}`, password: "e2e-password-123" };
