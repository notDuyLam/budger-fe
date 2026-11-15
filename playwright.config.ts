import { defineConfig, devices } from "@playwright/test";
import { getLocalSupabase } from "./e2e/local-env";

// Next.js không ghi đè biến môi trường đã có sẵn, nên các giá trị dưới đây thắng `.env.local`
// và app trong E2E luôn trỏ tới Supabase LOCAL.
const local = getLocalSupabase();
const PORT = 3100;

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 60_000,
  workers: 1,
  use: { baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  projects: [
    { name: "mobile", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, hasTouch: true } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: local.url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: local.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: local.serviceRoleKey,
      GEMINI_API_KEY: "e2e-disabled",
      MY_USER_ID: "",
    },
  },
});
