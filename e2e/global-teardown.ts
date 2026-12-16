// Xóa mọi tài khoản test (đuôi TEST_EMAIL_DOMAIN) sau khi chạy: staging cũng là DB chính, không để rác lại.
// Xóa tài khoản kéo theo ví, giao dịch, thông báo của nó (ON DELETE CASCADE).
import { createClient } from "@supabase/supabase-js";
import { TEST_EMAIL_DOMAIN, getLocalSupabase } from "./local-env";

export default async function globalTeardown() {
  const { url, serviceRoleKey } = getLocalSupabase();
  const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  const ids: string[] = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw error;
    ids.push(...data.users.filter((u) => u.email?.endsWith(TEST_EMAIL_DOMAIN)).map((u) => u.id));
    if (data.users.length < 1000) break;
  }
  const failed: string[] = [];
  for (const id of ids) {
    const { error } = await admin.auth.admin.deleteUser(id);
    if (error) failed.push(`${id}: ${error.message}`);
  }
  console.log(`[teardown] deleted ${ids.length - failed.length}/${ids.length} test accounts`);
  if (failed.length) throw new Error(`[teardown] could not delete:\n${failed.join("\n")}`);
}
