// `npm run dev:staging`: chạy app trên máy, nối vào Supabase STAGING (đọc .env.staging), cổng 3001.
// Dùng bản build (không `next dev`: dev rò worker, BUG-026). Tự dừng nếu .env.staging trỏ vào production.
import { spawnSync } from "node:child_process";

process.loadEnvFile(".env.staging");
process.env.NEXT_DIST_DIR = ".next-staging";
const { NEXT_PUBLIC_SUPABASE_URL: url, PRODUCTION_SUPABASE_URL: prod } = process.env;
if (!url || !prod || new URL(url).host === new URL(prod).host) {
  console.error("Dừng: .env.staging thiếu NEXT_PUBLIC_SUPABASE_URL/PRODUCTION_SUPABASE_URL hoặc đang trỏ vào production.");
  process.exit(1);
}
console.log(`Staging: ${url}`);
const run = (cmd) => spawnSync(cmd, { shell: true, stdio: "inherit", env: process.env }).status;
if (run("npx next build") !== 0) process.exit(1);
process.exit(run("npx next start -p 3001") ?? 1);
