// Edge function `notify`: nhận thông báo ngân hàng từ điện thoại (MacroDroid).
// Spec: docs/product/features/bank-notification-sync.md
// S1: kiểm khóa đồng bộ → lưu nguyên văn vào raw_notifications (status 'pending'). Chưa tạo giao dịch (S2).
// Deploy với --no-verify-jwt: điện thoại không có phiên đăng nhập, khóa `x-sync-key` thay cho đăng nhập.
import { createClient } from "npm:@supabase/supabase-js@2";
import { parseNotifyBody, sha256Hex } from "../_shared/notify-input.ts";

const json = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const key = req.headers.get("x-sync-key")?.trim();
  if (!key) return json({ error: "unauthorized" }, 401);

  const supabase = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");

  // Tra khóa bằng mã băm trên cột UNIQUE: không so khớp khóa gốc, không ghi khóa vào log.
  const { data: owner, error: keyErr } = await supabase
    .from("sync_keys")
    .select("user_id")
    .eq("key_hash", await sha256Hex(key))
    .maybeSingle();
  if (keyErr) {
    console.error("sync_keys lookup failed:", keyErr.message);
    return json({ error: "server_error" }, 500); // 500 để MacroDroid gửi lại
  }
  if (!owner) return json({ error: "unauthorized" }, 401);

  // Body hỏng (ví dụ dấu " trong nội dung làm vỡ JSON) vẫn được lưu kèm lý do, để không mất thông báo.
  const input = parseNotifyBody(await req.text(), req.headers.get("content-type") ?? "", new URL(req.url).searchParams);
  const row = "error" in input
    ? { app: "(invalid)", text: input.raw, status: "unparsed", reason: input.error }
    : { app: input.app, text: input.fullText };

  const { data, error: insErr } = await supabase
    .from("raw_notifications")
    .insert({ user_id: owner.user_id, ...row, text_hash: await sha256Hex(row.text) })
    .select("id")
    .single();
  if (insErr) {
    console.error("raw_notifications insert failed:", insErr.message);
    return json({ error: "server_error" }, 500);
  }

  return "error" in input ? json({ error: input.error, id: data.id }, 400) : json({ status: "stored", id: data.id }, 200);
});
