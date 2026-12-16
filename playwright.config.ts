import { defineConfig, devices } from "@playwright/test";
import { getLocalSupabase } from "./e2e/local-env";

// Next.js không ghi đè biến môi trường đã có sẵn, nên các giá trị dưới đây thắng `.env.local`
// và app trong E2E luôn trỏ tới Supabase LOCAL, hoặc STAGING khi chạy `E2E_TARGET=staging` (xem e2e/local-env.ts).
const local = getLocalSupabase();
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  timeout: 60_000,
  workers: 1,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    // Bản build thay cho `next dev`: dev (Turbopack) bỏ lại hàng trăm worker node khi chạy trình duyệt thật (845 worker, 9 GB RAM ngày 2026-12-07).
    command: `npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 300_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: local.url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: local.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: local.serviceRoleKey,
      GEMINI_API_KEY: "e2e-disabled",
      MY_USER_ID: "",
    },
  },
});
