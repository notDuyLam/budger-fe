import { createClient } from "@supabase/supabase-js";

export function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey || serviceRoleKey === "your-supabase-service-role-key") {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY is not configured in .env.local. Please set your real service role key."
    );
  }

  return createClient(supabaseUrl, serviceRoleKey);
}
