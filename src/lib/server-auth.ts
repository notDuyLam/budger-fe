// M4: API route xác thực đầy đủ bằng supabase.auth.getUser(token) (spec auth-account.md). Chỉ dùng ở server.
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";

/** Xác thực `Authorization: Bearer …`: trả id người dùng, hoặc response 401/500. */
export async function authenticate(request: NextRequest): Promise<{ userId: string } | NextResponse> {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.json({ error: "Server auth is not configured" }, { status: 500 });
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.getUser(token);
  if (error || !data.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return { userId: data.user.id };
}

/** Trả về response 401 nếu thiếu hoặc sai token `Authorization: Bearer …`; hợp lệ thì trả null. */
export async function requireUser(request: NextRequest): Promise<NextResponse | null> {
  const r = await authenticate(request);
  return r instanceof NextResponse ? r : null;
}
