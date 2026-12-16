// Edge function `notify`: nhận thông báo ngân hàng từ điện thoại (MacroDroid).
// Spec: docs/product/features/bank-notification-sync.md
// Kiểm khóa đồng bộ → lưu nguyên văn vào raw_notifications → áp mẫu → ghi tiền qua save_synced_transaction (S2).
// Deploy với --no-verify-jwt: điện thoại không có phiên đăng nhập, khóa `x-sync-key` thay cho đăng nhập.
import { createClient } from "npm:@supabase/supabase-js@2";
import { parseNotifyBody, sha256Hex } from "../_shared/notify-input.ts";
import { makeProcessDb, processNotification } from "../_shared/process.ts";

export const RATE_LIMIT_PER_MINUTE = 60;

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

  // BUG-037: khóa bị lộ thì kẻ gian gửi được không giới hạn. Giới hạn mỗi tài khoản RATE_LIMIT_PER_MINUTE thông báo/phút
  // (điện thoại thật chỉ vài thông báo/phút). Vượt thì 429 và KHÔNG lưu; cách xử lý triệt để vẫn là tạo khóa mới.
  const { count: recent, error: rateErr } = await supabase
    .from("raw_notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", owner.user_id)
    .gte("received_at", new Date(Date.now() - 60_000).toISOString());
  if (rateErr) {
    console.error("rate check failed:", rateErr.message);
    return json({ error: "server_error" }, 500);
  }
  if ((recent ?? 0) >= RATE_LIMIT_PER_MINUTE) return json({ error: "rate_limited" }, 429);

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

  if ("error" in input) return json({ error: input.error, id: data.id }, 400);

  // Lỗi khi áp mẫu/ghi tiền: trả 500 (spec Ràng buộc) để điện thoại gửi lại; gửi lại bị chống trùng chặn ghi 2 lần.
  // Dòng lỗi giữ 'pending', vẫn xử lý lại được bằng "Process waiting".
  try {
    const { data: templates, error: tErr } = await supabase
      .from("parser_templates")
      .select("id, app, template, type, wallet_id")
      .eq("user_id", owner.user_id)
      .eq("enabled", true)
      .order("priority", { ascending: false })
      .order("created_at", { ascending: true });
    if (tErr) throw tErr;
    const status = await processNotification(
      { id: data.id, app: row.app, text: row.text, reason: null },
      templates ?? [],
      makeProcessDb(supabase),
    );
    return json({ status, id: data.id }, 200);
  } catch (err) {
    console.error("process failed:", err instanceof Error ? err.message : String(err));
    return json({ error: "processing_failed", id: data.id }, 500);
  }
});
