// Lớp chặn thứ hai: mọi request từ trình duyệt tới Supabase cloud (*.supabase.co) đều bị chặn và làm test fail,
// trừ đúng project staging khi chạy `E2E_TARGET=staging` (đã kiểm khác production trong local-env.ts).
import { test as base, expect } from "@playwright/test";
import { allowedCloudHost } from "./local-env";

const stagingHost = allowedCloudHost();

export const test = base.extend<{ blockCloud: void }>({
  blockCloud: [
    async ({ context }, use) => {
      const hits: string[] = [];
      await context.route(/https?:\/\/[^/]*\.supabase\.co\//, (route) => {
        if (stagingHost && new URL(route.request().url()).host === stagingHost) return route.continue();
        hits.push(route.request().url());
        return route.abort();
      });
      await use();
      expect(hits, "E2E đã cố gọi Supabase production").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
