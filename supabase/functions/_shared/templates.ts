// Bộ máy mẫu bóc tách thông báo ngân hàng. TypeScript thuần, dùng chung cho edge function (Deno), API Next và Vitest.
// Spec: docs/product/features/bank-notification-sync.md (mục Input, Ràng buộc).

export type TemplateType = "expense" | "income" | "ignore";

export type ParsedTransaction = {
  amount: number; // số nguyên VND > 0
  merchant: string;
  type: "expense" | "income";
  balance?: number; // số dư ngân hàng báo (thẻ tín dụng: dư nợ, đổi dấu ở DB)
  ref?: string; // mã giao dịch của ngân hàng
};

export type IgnoredMatch = { ignored: true };

export type TemplateMatchResult = ParsedTransaction | IgnoredMatch;

const PLACEHOLDERS: Record<string, string> = {
  "{amount}": "(?<amount>[\\d.,]+)",
  "{balance}": "(?<balance>-?[\\d.,]+)",
  "{ref}": "(?<ref>\\S+)",
  "{merchant}": "(?<merchant>.+?)",
  "{any}": "(?:.*?)",
};

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const normalize = (s: string) => (s || "").trim().replace(/\s+/g, " ");

/**
 * Đọc số tiền VND: "5,100,000" / "114.000" / "5,100,000.00" / "9,000,00".
 * Đuôi thập phân 2 chữ số chỉ được là 00 (VND không có xu); khác 00 thì trả null, không đoán.
 */
export function parseVnd(raw: string): number | null {
  let s = (raw || "").trim();
  const neg = s.startsWith("-");
  if (neg) s = s.slice(1);
  // Chỉ nhận số có nhóm 3 chữ số ("5,100,000", "114.000") hoặc không ngăn cách ("20000"), đuôi tùy chọn ",00"/".00".
  // "20.5", "12,5", ".50" là mơ hồ: trả null, không đoán (review S2 #6).
  const m = /^(\d{1,3}(?:([.,])\d{3}(?:\2\d{3})*)?|\d+)(?:[.,](\d{2}))?$/.exec(s); // một loại dấu ngăn cách
  if (!m || (m[3] !== undefined && m[3] !== "00")) return null;
  const n = Number(m[1].replace(/[.,]/g, ""));
  if (!Number.isSafeInteger(n) || n > 9_999_999_999_999) return null; // vừa NUMERIC(15,2) (review S2 #7)
  return neg ? -n : n;
}

/** Trả thông báo lỗi nếu mẫu không hợp lệ, null nếu hợp lệ. `{amount}` bắt buộc với thu/chi. */
export function validateTemplate(template: string, type: TemplateType = "expense"): string | null {
  const norm = normalize(template);
  if (!norm) return "Template cannot be empty";
  for (const ph of norm.match(/\{[^}]*\}/g) || []) {
    if (!(ph.toLowerCase() in PLACEHOLDERS)) {
      return `Unknown placeholder: ${ph}. Allowed: ${Object.keys(PLACEHOLDERS).join(", ")}`;
    }
  }
  for (const ph of ["{amount}", "{balance}", "{ref}", "{merchant}"]) {
    const count = norm.toLowerCase().split(ph).length - 1;
    if (count > 1) return `Template cannot contain more than one ${ph}`;
    if (ph === "{amount}" && type !== "ignore" && count === 0) return "Template must contain exactly one {amount} placeholder";
  }
  return null;
}

/** Mẫu → RegExp neo hai đầu, không phân biệt hoa thường; khoảng trắng trong mẫu khớp mọi chuỗi khoảng trắng. */
export function compileTemplate(template: string): RegExp {
  const parts = normalize(template).split(/(\{amount\}|\{balance\}|\{ref\}|\{merchant\}|\{any\})/i);
  const body = parts
    .filter(Boolean)
    .map((p) => PLACEHOLDERS[p.toLowerCase()] ?? escapeRegex(p).replace(/ /g, "\\s+"))
    .join("");
  return new RegExp(`^${body}$`, "i");
}

/**
 * Áp một mẫu lên nguyên văn thông báo. Không khớp, hoặc số tiền/số dư đọc không chắc chắn: trả null (không đoán).
 * `merchant` rỗng thì dùng tên app; cắt 200 ký tự.
 */
export function applyTemplate(
  template: string,
  type: TemplateType,
  appName: string,
  text: string,
): TemplateMatchResult | null {
  if (!text || validateTemplate(template, type)) return null;
  const m = compileTemplate(template).exec(normalize(text));
  if (!m) return null;
  if (type === "ignore") return { ignored: true };

  const g = m.groups ?? {};
  const amount = parseVnd(g.amount ?? "");
  if (amount === null || amount <= 0) return null;
  let balance: number | undefined;
  if (g.balance !== undefined) {
    const b = parseVnd(g.balance);
    if (b === null) return null;
    balance = b;
  }
  const merchant = ((g.merchant ?? "").trim() || appName.trim() || "Unknown").slice(0, 200);
  return { amount, merchant, type, balance, ref: g.ref || undefined };
}

/** Mẫu đầu tiên khớp thắng. `templates` đã xếp theo ưu tiên (cao trước) rồi ngày tạo (cũ trước). */
export function matchTemplates<T extends { app: string; template: string; type: TemplateType }>(
  templates: T[],
  appName: string,
  text: string,
): { template: T; result: TemplateMatchResult } | null {
  const app = appName.toLowerCase();
  for (const t of templates) {
    if (!app.includes(t.app.toLowerCase())) continue;
    const result = applyTemplate(t.template, t.type, appName, text);
    if (result) return { template: t, result };
  }
  return null;
}
