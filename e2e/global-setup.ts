// Tạo user test trên Supabase local (bỏ qua nếu đã có).
import { createClient } from "@supabase/supabase-js";
import { E2E_USER, getLocalSupabase } from "./local-env";

export default async function globalSetup() {
  const { url, serviceRoleKey } = getLocalSupabase();
  const admin = createClient(url, serviceRoleKey, { auth: { persistSession: false } });
  const { error } = await admin.auth.admin.createUser({
    email: E2E_USER.email,
    password: E2E_USER.password,
    email_confirm: true,
  });
  if (error && !/already been registered|already exists/i.test(error.message)) {
    throw error;
  }
}
