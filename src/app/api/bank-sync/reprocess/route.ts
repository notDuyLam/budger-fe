// Xử lý lại các thông báo pending/unparsed của người dùng đang đăng nhập (sau khi lưu mẫu mới, hoặc bấm "Process").
// Service role chỉ dùng SAU khi đã xác thực, và mọi truy vấn đều lọc theo user_id đó (ARCHITECTURE 3.2).
// Số liệu đọc lại từ nguyên văn đã lưu trong DB, không nhận gì từ client.
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { authenticate } from "@/lib/server-auth";
import { makeProcessDb, processNotification, type SupabaseLike } from "../../../../../supabase/functions/_shared/process";

// BUG-040: mỗi lần gọi chỉ chạy tới TIME_BUDGET_MS rồi trả `next` (thời điểm nhận của dòng cuối ĐÃ xử lý, chuỗi gốc giữ µs);
// trình duyệt gọi lại với `?after=next` cho tới khi hết. Dòng đã xử lý vẫn đúng dù lần gọi bị ngắt giữa chừng.
export const maxDuration = 60;
const TIME_BUDGET_MS = 20_000;

export async function POST(request: NextRequest) {
  const started = Date.now();
  const after = request.nextUrl.searchParams.get("after");
  if (after !== null && Number.isNaN(Date.parse(after))) return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
  const auth = await authenticate(request);
  if (auth instanceof NextResponse) return auth;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return NextResponse.json({ error: "Bank sync is not configured on the server" }, { status: 500 });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  const [rawRes, tplRes] = await Promise.all([
    admin
      .from("raw_notifications")
      .select("id, app, text, reason, received_at")
      .eq("user_id", auth.userId)
      .in("status", ["pending", "unparsed"])
      .gt("received_at", after ?? "-infinity")
      .order("received_at", { ascending: true }) // cũ trước: chống trùng giữ lại bản đến trước
      .limit(500),
    admin
      .from("parser_templates")
      .select("id, app, template, type, wallet_id")
      .eq("user_id", auth.userId)
      .eq("enabled", true)
      .order("priority", { ascending: false })
      .order("created_at", { ascending: true }),
  ]);
  if (rawRes.error || tplRes.error) return NextResponse.json({ error: "Failed to load notifications" }, { status: 500 });

  const db = makeProcessDb(admin as unknown as SupabaseLike);
  const counts: Record<string, number> = {};
  const rows = rawRes.data ?? [];
  let next: string | null = null;
  for (const [i, raw] of rows.entries()) {
    // Luôn xử lý ít nhất một dòng để con trỏ luôn tiến (reviewer S3 #4).
    if (i > 0 && Date.now() - started > TIME_BUDGET_MS) {
      next = rows[i - 1].received_at;
      break;
    }
    try {
      const status = await processNotification(raw, tplRes.data ?? [], db);
      counts[status] = (counts[status] ?? 0) + 1;
    } catch {
      counts.error = (counts.error ?? 0) + 1; // dòng giữ nguyên trạng thái, lần sau xử lý lại
    }
  }
  // shortcut: dòng trùng đúng received_at (µs) với dòng cuối đã xử lý sẽ bị bỏ qua lần sau; nếu gặp thì thêm id vào con trỏ.
  if (!next && rows.length === 500) next = rows[499].received_at;
  return NextResponse.json({ counts, next });
}
