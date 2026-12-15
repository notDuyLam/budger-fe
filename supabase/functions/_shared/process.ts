// Xử lý một thông báo đã lưu: áp mẫu rồi ghi tiền qua hàm DB save_synced_transaction (spec: Output bước 3-4).
// Dùng chung cho edge function `notify` và API xử lý lại (/api/bank-sync/reprocess). Không phụ thuộc Supabase client:
// người gọi truyền vào 2 thao tác DB, nên test được bằng Vitest.
import { matchTemplates, type TemplateType } from "./templates.ts";

export type RawRow = { id: string; app: string; text: string; reason: string | null };
export type TemplateRow = { id: string; app: string; template: string; type: TemplateType; wallet_id: string | null };

export interface ProcessDb {
  /** Đổi trạng thái thông báo; chỉ đụng dòng còn pending/unparsed. */
  setStatus(id: string, status: "unparsed" | "ignored", reason: string, templateId?: string): Promise<void>;
  /** Gọi save_synced_transaction; trả trạng thái cuối (created/matched/duplicate/unparsed…). */
  save(args: {
    p_raw_id: string;
    p_template_id: string;
    p_amount: number;
    p_description: string;
    p_ref: string | null;
    p_bank_balance: number | null;
  }): Promise<string>;
}

export async function processNotification(raw: RawRow, templates: TemplateRow[], db: ProcessDb): Promise<string> {
  if (raw.reason?.startsWith("invalid_")) return "skipped"; // BUG-034: body hỏng không bao giờ đem áp mẫu

  const m = matchTemplates(templates, raw.app, raw.text);
  if (!m) {
    await db.setStatus(raw.id, "unparsed", "no matching template");
    return "unparsed";
  }
  if ("ignored" in m.result) {
    await db.setStatus(raw.id, "ignored", "ignore template", m.template.id);
    return "ignored";
  }
  if (!m.template.wallet_id) {
    await db.setStatus(raw.id, "unparsed", "template has no wallet", m.template.id); // Q28
    return "unparsed";
  }
  return db.save({
    p_raw_id: raw.id,
    p_template_id: m.template.id,
    p_amount: m.result.amount,
    p_description: m.result.merchant,
    p_ref: m.result.ref ?? null,
    p_bank_balance: m.result.balance ?? null,
  });
}

/** Supabase client tối thiểu cần cho makeProcessDb (tránh import kiểu của supabase-js, khác nhau giữa Deno và Next). */
type QueryResult = PromiseLike<{ error: { message: string } | null; data?: unknown }>;
export interface SupabaseLike {
  from(table: string): {
    update(v: Record<string, unknown>): { eq(c: string, v: string): { in(c: string, v: string[]): QueryResult } };
  };
  rpc(fn: string, args: Record<string, unknown>): QueryResult;
}

/** ProcessDb trên một Supabase client có quyền service role. */
export function makeProcessDb(client: SupabaseLike): ProcessDb {
  return {
    async setStatus(id, status, reason, templateId) {
      const { error } = await client
        .from("raw_notifications")
        .update({ status, reason, template_id: templateId ?? null })
        .eq("id", id)
        .in("status", ["pending", "unparsed"]);
      if (error) throw new Error(error.message);
    },
    async save(args) {
      const { data, error } = await client.rpc("save_synced_transaction", args);
      if (error) throw new Error(error.message);
      return String(data);
    },
  };
}
