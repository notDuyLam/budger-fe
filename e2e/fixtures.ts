// Lớp chặn thứ hai: mọi request từ trình duyệt tới Supabase cloud (*.supabase.co) đều bị chặn và làm test fail.
import { test as base, expect } from "@playwright/test";

export const test = base.extend<{ blockCloud: void }>({
  blockCloud: [
    async ({ context }, use) => {
      const hits: string[] = [];
      await context.route(/https?:\/\/[^/]*\.supabase\.co\//, (route) => {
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
