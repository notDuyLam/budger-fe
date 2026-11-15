// supabase/functions/notify/parsers.ts
// Pure functions for bank notification parsing.
// NOTE: Mark as "needs real samples" - Replace/refine with real notification texts from your bank app(s).

import type { ParsedTransaction } from "../_shared/templates.ts";
export type { ParsedTransaction };

/**
 * Clean and parse VND amount strings like:
 * "250,000", "250.000", "1,250,000 VND", "50000"
 */
function parseVNDAmount(amountStr: string): number {
  const digitsOnly = amountStr.replace(/[^\d]/g, "");
  const val = parseInt(digitsOnly, 10);
  return isNaN(val) ? 0 : val;
}

/**
 * Placeholder / Generic Parser
 * Handles patterns like:
 * "Your account -250,000 VND at Highlands Coffee"
 * "Your account +5,000,000 VND from Company XYZ"
 * "TK 123456 -50,000 VND tai Highlands Coffee"
 * "TK 123456 +1,000,000 VND tu Cong ty"
 * NOTE: Needs real samples from user's bank!
 */
export function parseGeneric(text: string): ParsedTransaction | null {
  try {
    // Pattern 1: User prompt format - "Your account [-+]amount [VND] at|from merchant"
    const promptPattern = /Your\s+account\s+([+-])\s*([\d.,]+)\s*(?:VND|đ)?\s+(?:at|from)\s+(.+)$/i;
    const matchPrompt = text.match(promptPattern);
    if (matchPrompt) {
      const sign = matchPrompt[1];
      const amount = parseVNDAmount(matchPrompt[2]);
      const merchant = matchPrompt[3].trim();
      if (amount > 0 && merchant.length > 0) {
        return {
          amount,
          merchant,
          type: sign === "-" ? "expense" : "income",
        };
      }
    }

    // Pattern 2: Common Vietnamese SMS/notification format:
    // e.g. "TK ... [-+]amount VND (tai|tu|tai merchant|ND: merchant)"
    const vnPattern = /(?:TK|Tai khoan|So du|GD)?.*?([+-])\s*([\d.,]+)\s*(?:VND|đ|d)?.*?(?:tai|tu|ND:|cho)\s+([^.]+)/i;
    const matchVn = text.match(vnPattern);
    if (matchVn) {
      const sign = matchVn[1];
      const amount = parseVNDAmount(matchVn[2]);
      let merchant = matchVn[3].trim();
      // Clean up common trailing fragments like "So du", "vao ngay", etc.
      merchant = merchant.replace(/\s+(?:vao|ngay|SD|So du|luc|balance).*$/i, "").trim();
      if (amount > 0 && merchant.length > 0) {
        return {
          amount,
          merchant,
          type: sign === "-" ? "expense" : "income",
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Vietcombank Parser (VCB Digibank)
 * NOTE: Placeholder - needs real samples from user's bank!
 * Examples:
 * "Your account -250,000 VND at Highlands Coffee"
 * "VCB: TK 001100... -250,000 VND vao 12:30. SD: 1,500,000 VND. ND: Highlands Coffee"
 * "VCB: TK 001100... +1,000,000 VND. ND: Luong thang 9"
 */
export function parseVietcombank(text: string): ParsedTransaction | null {
  try {
    // Check user sample format first
    const gen = parseGeneric(text);
    if (gen) return gen;

    // Pattern for VCB OTT / SMS with "ND:" (Noi dung)
    const vcbNdPattern = /([+-])\s*([\d.,]+)\s*(?:VND|đ)?.*?ND:\s*([^.\n]+)/i;
    const match = text.match(vcbNdPattern);
    if (match) {
      const sign = match[1];
      const amount = parseVNDAmount(match[2]);
      const merchant = match[3].trim();
      if (amount > 0 && merchant.length > 0) {
        return {
          amount,
          merchant,
          type: sign === "-" ? "expense" : "income",
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Techcombank Parser (Techcombank Mobile)
 * NOTE: Placeholder - needs real samples from user's bank!
 * Example:
 * "GD: -50,000 VND 03/10/2026 tai Pho 24. So du: 2,300,000 VND"
 */
export function parseTechcombank(text: string): ParsedTransaction | null {
  try {
    const gen = parseGeneric(text);
    if (gen) return gen;

    const tcbPattern = /(?:GD|Giao dich)?:\s*([+-])\s*([\d.,]+)\s*(?:VND|đ)?.*?(?:tai|tu)\s+([^.\n]+)/i;
    const match = text.match(tcbPattern);
    if (match) {
      const sign = match[1];
      const amount = parseVNDAmount(match[2]);
      let merchant = match[3].trim();
      merchant = merchant.replace(/\s+(?:So du|vao ngay|ngay|SD).*$/i, "").trim();
      if (amount > 0 && merchant.length > 0) {
        return {
          amount,
          merchant,
          type: sign === "-" ? "expense" : "income",
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Main parser entry point:
 * Selects bank parser based on `app`, falls back to generic.
 * Never throws an error; returns null if nothing matches.
 */
export function parseNotification(app: string, text: string): ParsedTransaction | null {
  if (!text || typeof text !== "string") return null;

  const normalizedApp = (app || "").toLowerCase().trim();

  try {
    if (normalizedApp.includes("vietcom") || normalizedApp.includes("vcb")) {
      return parseVietcombank(text) ?? parseGeneric(text);
    }

    if (normalizedApp.includes("techcom") || normalizedApp.includes("tcb")) {
      return parseTechcombank(text) ?? parseGeneric(text);
    }

    // Default parser for any other bank app or generic notification
    return parseGeneric(text);
  } catch {
    return null;
  }
}
