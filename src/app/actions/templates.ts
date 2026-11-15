"use server";

import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { applyTemplate, validateTemplate } from "@/lib/templates";

export interface ParserTemplate {
  id: string;
  app: string;
  template: string;
  type: "expense" | "income" | "ignore";
  priority: number;
  enabled: boolean;
  created_at: string;
}

export interface RawNotificationItem {
  id: string;
  app: string;
  text: string;
  dedupe_key: string;
  parsed: boolean;
  parse_error: string | null;
  expense_id: string | null;
  created_at: string;
}

/**
 * Fetch unparsed raw notifications
 */
export async function getUnparsedNotifications(): Promise<{
  success: boolean;
  data: RawNotificationItem[];
  error?: string;
}> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("raw_notifications")
      .select("*")
      .eq("parsed", false)
      .order("created_at", { ascending: false });

    if (error) throw error;
    return { success: true, data: (data || []) as RawNotificationItem[] };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, data: [], error: msg };
  }
}

/**
 * Save new template and retroactively re-parse matching raw notifications
 */
export async function saveTemplateAndReparse(params: {
  app: string;
  template: string;
  type: "expense" | "income" | "ignore";
  priority?: number;
  userId?: string;
}): Promise<{
  success: boolean;
  fixedCount: number;
  templateId?: string;
  error?: string;
}> {
  try {
    const { app, template, type, priority = 0, userId } = params;

    const valErr = validateTemplate(template, type);
    if (valErr) {
      return { success: false, fixedCount: 0, error: valErr };
    }

    const supabase = getSupabaseAdmin();

    // 1. Insert into parser_templates
    const { data: newTemplate, error: insertErr } = await supabase
      .from("parser_templates")
      .insert({
        app: app.trim(),
        template: template.trim(),
        type,
        priority: Number(priority) || 0,
        enabled: true,
      })
      .select("id")
      .single();

    if (insertErr) throw insertErr;

    // 2. Resolve user ID & wallet only if not 'ignore'
    let targetUserId = userId || process.env.MY_USER_ID;
    let walletId: string | null = null;

    if (type !== "ignore") {
      if (!targetUserId) {
        const { data: anyWallet } = await supabase
          .from("wallets")
          .select("user_id")
          .limit(1)
          .single();
        targetUserId = anyWallet?.user_id;
      }

      if (targetUserId) {
        const { data: wallets } = await supabase
          .from("wallets")
          .select("id, name")
          .eq("user_id", targetUserId)
          .order("created_at", { ascending: true });

        if (wallets && wallets.length > 0) {
          const match = wallets.find(
            (w) =>
              w.name.toLowerCase().includes(app.toLowerCase()) ||
              app.toLowerCase().includes(w.name.toLowerCase())
          );
          walletId = match ? match.id : wallets[0].id;
        }
      }
    }

    // 3. Retroactive pass: find all unparsed notifications matching this app
    const { data: unparsedRows, error: unparsedErr } = await supabase
      .from("raw_notifications")
      .select("id, app, text, created_at")
      .eq("parsed", false);

    if (unparsedErr) throw unparsedErr;

    let fixedCount = 0;
    const appLower = app.toLowerCase();

    for (const row of unparsedRows || []) {
      const rowAppLower = (row.app || "").toLowerCase();
      // Only process rows from the same or matching app
      if (!rowAppLower.includes(appLower) && !appLower.includes(rowAppLower)) {
        continue;
      }

      const match = applyTemplate(template, type, row.app, row.text);
      if (match) {
        if ("ignored" in match && match.ignored) {
          // Update raw notification as parsed and ignored
          await supabase
            .from("raw_notifications")
            .update({
              parsed: true,
              parse_error: "ignored",
            })
            .eq("id", row.id);

          fixedCount++;
        } else if (targetUserId && walletId && "amount" in match) {
          // Insert transaction for expense/income
          const { data: newTx, error: txErr } = await supabase
            .from("transactions")
            .insert({
              user_id: targetUserId,
              wallet_id: walletId,
              amount: match.amount,
              description: match.merchant,
              type: match.type === "income" ? "INCOME" : "EXPENSE",
              status: "COMPLETED",
              source: "notification",
              created_at: row.created_at || new Date().toISOString(),
            })
            .select("id")
            .single();

          if (!txErr && newTx) {
            await supabase
              .from("raw_notifications")
              .update({
                parsed: true,
                expense_id: newTx.id,
                parse_error: null,
              })
              .eq("id", row.id);

            fixedCount++;
          }
        }
      }
    }

    return {
      success: true,
      fixedCount,
      templateId: newTemplate.id,
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, fixedCount: 0, error: msg };
  }
}

/**
 * Fetch all parser templates
 */
export async function getTemplates(): Promise<{
  success: boolean;
  data: ParserTemplate[];
  error?: string;
}> {
  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("parser_templates")
      .select("*")
      .order("priority", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) throw error;
    return { success: true, data: (data || []) as ParserTemplate[] };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, data: [], error: msg };
  }
}

/**
 * Toggle template enabled state
 */
export async function toggleTemplateEnabled(
  id: string,
  enabled: boolean
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("parser_templates")
      .update({ enabled })
      .eq("id", id);

    if (error) throw error;
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg };
  }
}

/**
 * Update an existing template
 */
export async function updateTemplate(
  id: string,
  data: {
    app: string;
    template: string;
    type: "expense" | "income" | "ignore";
    priority: number;
    enabled?: boolean;
  }
): Promise<{ success: boolean; error?: string }> {
  try {
    const valErr = validateTemplate(data.template, data.type);
    if (valErr) {
      return { success: false, error: valErr };
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("parser_templates")
      .update({
        app: data.app.trim(),
        template: data.template.trim(),
        type: data.type,
        priority: Number(data.priority) || 0,
        ...(typeof data.enabled === "boolean" ? { enabled: data.enabled } : {}),
      })
      .eq("id", id);

    if (error) throw error;
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg };
  }
}

/**
 * Delete a template
 */
export async function deleteTemplate(
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("parser_templates")
      .delete()
      .eq("id", id);

    if (error) throw error;
    return { success: true };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return { success: false, error: msg };
  }
}
