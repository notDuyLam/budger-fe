import { createClient } from "@supabase/supabase-js";
import {
  applyTemplate,
  type ParsedTransaction,
  type TemplateMatchResult,
} from "../_shared/templates.ts";
import { parseNotification } from "./parsers.ts";

/**
 * Constant-time string comparison using SHA-256 digests
 * to prevent timing attacks.
 */
async function secureCompare(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const hashA = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(a)));
  const hashB = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(b)));

  let diff = 0;
  for (let i = 0; i < hashA.length; i++) {
    diff |= hashA[i] ^ hashB[i];
  }
  return diff === 0;
}

/**
 * Generate SHA-256 dedupe key based on app, text, and current minute bucket.
 */
async function generateDedupeKey(app: string, text: string): Promise<string> {
  const minuteBucket = Math.floor(Date.now() / 60000);
  const raw = `${app}|${text}|${minuteBucket}`;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

Deno.serve(async (req: Request) => {
  // 1. Only accept POST. Otherwise return 405.
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  // 2. Secret authentication check
  const mySecret = Deno.env.get("MY_SECRET");
  const clientSecret = req.headers.get("x-secret");

  if (!mySecret || !clientSecret) {
    return new Response("Unauthorized", { status: 401 });
  }

  const isSecretValid = await secureCompare(clientSecret, mySecret);
  if (!isSecretValid) {
    return new Response("Unauthorized", { status: 401 });
  }

  // 3. Parse JSON body { app: string, title?: string, text: string }
  let body: { app?: unknown; title?: unknown; text?: unknown };
  try {
    body = await req.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }

  const { app, title, text } = body;
  if (
    typeof app !== "string" ||
    !app.trim() ||
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 2000
  ) {
    return new Response("Bad Request: invalid 'app' or 'text'", { status: 400 });
  }

  // Validate optional title (under 500 chars if provided)
  if (title !== undefined && title !== null) {
    if (typeof title !== "string" || title.length > 500) {
      return new Response("Bad Request: 'title' must be a string under 500 chars", { status: 400 });
    }
  }

  // If title is present and non-empty, combine: fullText = title + " " + text
  const fullText =
    typeof title === "string" && title.trim()
      ? `${title.trim()} ${text.trim()}`
      : text;

  // 4. Build dedupe_key using fullText
  const dedupe_key = await generateDedupeKey(app, fullText);

  // Initialize Supabase service role client
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseServiceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const supabase = createClient(supabaseUrl, supabaseServiceRoleKey);

  // 5. Insert into raw_notifications
  const { data: rawRow, error: rawError } = await supabase
    .from("raw_notifications")
    .insert({
      app,
      text: fullText,
      dedupe_key,
      parsed: false,
    })
    .select("id")
    .single();

  if (rawError) {
    // Unique violation error code in Postgres is 23505
    if (
      rawError.code === "23505" ||
      rawError.message?.toLowerCase().includes("duplicate") ||
      rawError.message?.toLowerCase().includes("unique")
    ) {
      return new Response("duplicate", { status: 200 });
    }
    console.error("Failed to insert raw_notification:", rawError.message);
    return new Response("Database error", { status: 500 });
  }

  console.log("Raw notification stored, id:", rawRow.id);

  // 6. Template matching & parsing
  let matchResult: TemplateMatchResult | null = null;

  try {
    // 6a. Load enabled templates ordered by priority desc, created_at asc
    const { data: templates, error: templatesErr } = await supabase
      .from("parser_templates")
      .select("id, app, template, type, priority, enabled")
      .eq("enabled", true)
      .order("priority", { ascending: false })
      .order("created_at", { ascending: true });

    if (templatesErr) {
      console.error("Error fetching parser_templates:", templatesErr.message);
    } else if (templates && templates.length > 0) {
      const appLower = app.toLowerCase();
      // Match where lower(app_input) contains lower(template.app)
      const matchingTemplates = templates.filter((t: { app?: string }) =>
        appLower.includes((t.app || "").toLowerCase())
      );

      for (const t of matchingTemplates) {
        const res = applyTemplate(
          t.template,
          t.type as "expense" | "income" | "ignore",
          app,
          fullText
        );
        if (res) {
          matchResult = res;
          console.log("Matched parser template id:", t.id);
          break; // First match wins
        }
      }
    }
  } catch (err) {
    console.error("Unexpected error in template matching:", err);
  }

  // Handle 'ignore' template match: do NOT insert expense, mark parsed = true, parse_error = 'ignored'
  if (matchResult && "ignored" in matchResult && matchResult.ignored) {
    await supabase
      .from("raw_notifications")
      .update({
        parsed: true,
        parse_error: "ignored",
      })
      .eq("id", rawRow.id);

    return new Response("ignored", { status: 200 });
  }

  let parsed: ParsedTransaction | null = matchResult as ParsedTransaction | null;

  // 6b. Fallback to hardcoded parsers if no template matched
  if (!parsed) {
    try {
      parsed = parseNotification(app, fullText);
      if (parsed) {
        console.log("Matched fallback hardcoded parser for app:", app);
      }
    } catch (err) {
      console.error("Unexpected error in fallback parseNotification:", err);
    }
  }

  if (!parsed) {
    await supabase
      .from("raw_notifications")
      .update({ parse_error: "no match" })
      .eq("id", rawRow.id);

    return new Response("saved, not parsed", { status: 200 });
  }

  // Insert into transactions (expenses/income) table
  const userId = Deno.env.get("MY_USER_ID");
  if (!userId) {
    console.error("MY_USER_ID env variable is not set.");
    await supabase
      .from("raw_notifications")
      .update({ parse_error: "MY_USER_ID not configured" })
      .eq("id", rawRow.id);

    return new Response("saved, not parsed", { status: 200 });
  }

  // Resolve matching wallet or fallback to user's first wallet
  let walletId: string | null = null;
  try {
    const { data: wallets, error: walletsErr } = await supabase
      .from("wallets")
      .select("id, name")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });

    if (walletsErr) {
      console.error("Error fetching wallets:", walletsErr.message);
    } else if (wallets && wallets.length > 0) {
      const match = wallets.find(
        (w) =>
          w.name.toLowerCase().includes(app.toLowerCase()) ||
          app.toLowerCase().includes(w.name.toLowerCase())
      );
      walletId = match ? match.id : wallets[0].id;
    }
  } catch (err) {
    console.error("Exception fetching wallets:", err);
  }

  if (!walletId) {
    console.error("No wallet found for user:", userId);
    await supabase
      .from("raw_notifications")
      .update({ parse_error: "no wallet available for user" })
      .eq("id", rawRow.id);

    return new Response("saved, not parsed", { status: 200 });
  }

  // Insert transaction
  const txPayload = {
    user_id: userId,
    wallet_id: walletId,
    amount: parsed.amount,
    type: parsed.type === "income" ? "INCOME" : "EXPENSE",
    description: parsed.merchant,
    status: "COMPLETED",
    source: "notification",
    created_at: new Date().toISOString(),
  };

  const { data: txRow, error: txError } = await supabase
    .from("transactions")
    .insert(txPayload)
    .select("id")
    .single();

  if (txError) {
    console.error("Failed to insert transaction:", txError.message);
    await supabase
      .from("raw_notifications")
      .update({ parse_error: txError.message })
      .eq("id", rawRow.id);

    return new Response("saved, not parsed", { status: 200 });
  }

  console.log("Transaction created successfully, id:", txRow.id);

  // Update raw notification with expense/transaction id and parsed = true
  await supabase
    .from("raw_notifications")
    .update({
      parsed: true,
      expense_id: txRow.id,
      parse_error: null,
    })
    .eq("id", rawRow.id);

  return new Response("ok", { status: 200 });
});
