// supabase/functions/_shared/templates.ts
// Pure functions for user-defined template compilation and matching.
// No Supabase or database dependencies.

export type ParsedTransaction = {
  amount: number;       // positive integer, in VND
  merchant: string;
  type: "expense" | "income";
};

export type IgnoredMatch = {
  ignored: true;
};

export type TemplateMatchResult = ParsedTransaction | IgnoredMatch;

/**
 * Escapes regex special characters in literal string segments.
 */
function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Validates a user-defined template string.
 * For type 'ignore', {amount} is NOT required.
 * Returns an error message string if invalid, or null if valid.
 */
export function validateTemplate(
  template: string,
  type: "expense" | "income" | "ignore" = "expense"
): string | null {
  if (!template || typeof template !== "string" || !template.trim()) {
    return "Template cannot be empty";
  }

  const norm = template.trim().replace(/\s+/g, " ");

  // 1. Check all bracketed placeholders
  const allPlaceholders = norm.match(/\{[^}]*\}/g) || [];
  for (const ph of allPlaceholders) {
    const lower = ph.toLowerCase();
    if (lower !== "{amount}" && lower !== "{merchant}" && lower !== "{any}") {
      return `Unknown placeholder: ${ph}. Allowed placeholders: {amount}, {merchant}, {any}`;
    }
  }

  // 2. {amount} requirement
  const amountMatches = norm.match(/\{amount\}/gi) || [];
  if (type !== "ignore") {
    if (amountMatches.length === 0) {
      return "Template must contain exactly one {amount} placeholder";
    }
    if (amountMatches.length > 1) {
      return "Template cannot contain more than one {amount} placeholder";
    }
  } else {
    // For 'ignore', amount is optional, but at most once if present
    if (amountMatches.length > 1) {
      return "Template cannot contain more than one {amount} placeholder";
    }
  }

  // 3. {merchant} is optional, but at most once
  const merchantMatches = norm.match(/\{merchant\}/gi) || [];
  if (merchantMatches.length > 1) {
    return "Template cannot contain more than one {merchant} placeholder";
  }

  // 4. Test compilation
  try {
    compileTemplate(norm);
  } catch (err) {
    return `Failed to compile template: ${err instanceof Error ? err.message : String(err)}`;
  }

  return null;
}

/**
 * Compiles a user template into an anchored, case-insensitive RegExp.
 *
 * Rules:
 * 1. Normalize template: trim, collapse whitespace runs to single space.
 * 2. Escape literal parts.
 * 3. Replace spaces with \s+.
 * 4. Placeholders:
 *    {amount}   -> (?<amount>[\d.,]+)
 *    {merchant} -> (?<merchant>.+?)
 *    {any}      -> (?:.*?)
 * 5. Anchor with ^...$, flag i.
 */
export function compileTemplate(template: string): RegExp {
  const norm = (template || "").trim().replace(/\s+/g, " ");

  // Tokenize by placeholders
  const tokenRegex = /(\{amount\}|\{merchant\}|\{any\})/gi;
  const parts = norm.split(tokenRegex);

  let pattern = "^";

  for (const part of parts) {
    if (!part) continue;

    const lower = part.toLowerCase();
    if (lower === "{amount}") {
      pattern += "(?<amount>[\\d.,]+)";
    } else if (lower === "{merchant}") {
      pattern += "(?<merchant>.+?)";
    } else if (lower === "{any}") {
      pattern += "(?:.*?)";
    } else {
      // Literal segment: escape regex chars, then replace space with \s+
      const escaped = escapeRegex(part);
      const withSpaces = escaped.replace(/ /g, "\\s+");
      pattern += withSpaces;
    }
  }

  pattern += "$";
  return new RegExp(pattern, "i");
}

/**
 * Applies a compiled template against a notification text.
 * For type 'ignore', returns { ignored: true } on match.
 * For expense/income, returns ParsedTransaction or null if text does not match or amount <= 0.
 * Never throws.
 */
export function applyTemplate(
  template: string,
  type: "expense" | "income" | "ignore",
  appName: string,
  text: string
): TemplateMatchResult | null {
  try {
    if (!template || !text || typeof text !== "string") {
      return null;
    }

    const validationErr = validateTemplate(template, type);
    if (validationErr) {
      return null;
    }

    const regex = compileTemplate(template);
    const normText = text.trim().replace(/\s+/g, " ");

    const match = regex.exec(normText);
    if (!match) {
      return null;
    }

    // Type 'ignore': match means ignore
    if (type === "ignore") {
      return { ignored: true };
    }

    if (!match.groups) {
      return null;
    }

    // Parse amount
    const rawAmountStr = match.groups.amount;
    if (!rawAmountStr) return null;

    const digitsOnly = rawAmountStr.replace(/[^\d]/g, "");
    const amount = parseInt(digitsOnly, 10);
    if (isNaN(amount) || amount <= 0) {
      return null;
    }

    // Parse merchant (optional: falls back to appName if not present or empty)
    let merchant = (match.groups.merchant || "").trim();
    if (!merchant) {
      merchant = (appName || "").trim() || "Unknown";
    }

    return {
      amount,
      merchant,
      type,
    };
  } catch {
    return null;
  }
}
