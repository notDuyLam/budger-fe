// Kiểm tra body điện thoại gửi lên và băm SHA-256. TypeScript thuần: dùng chung cho edge function (Deno) và Vitest.

export type NotifyInput = { app: string; fullText: string };

const MAX_APP = 100;
const MAX_TITLE = 500;
const MAX_TEXT = 2000;

/** Body hợp lệ: { app, title?, text }. Trả nguyên văn = "title text" (bỏ khoảng trắng thừa ở hai đầu). */
export function validateNotifyBody(body: unknown): NotifyInput | { error: string } {
  if (!body || typeof body !== "object") return { error: "invalid_body" };
  const { app, title, text } = body as Record<string, unknown>;
  if (typeof app !== "string" || !app.trim() || app.length > MAX_APP) return { error: "invalid_app" };
  if (typeof text !== "string" || !text.trim() || text.length > MAX_TEXT) return { error: "invalid_text" };
  if (title !== undefined && title !== null && (typeof title !== "string" || title.length > MAX_TITLE)) {
    return { error: "invalid_title" };
  }
  const t = typeof title === "string" ? title.trim() : "";
  return { app: app.trim(), fullText: t ? `${t} ${text.trim()}` : text.trim() };
}

/**
 * Đọc body theo Content-Type:
 * - `text/plain` (khuyên dùng với MacroDroid): body = nguyên văn thông báo, tên app ở query `?app=`. Không cần escape gì.
 * - form (`application/x-www-form-urlencoded`) hoặc JSON.
 * Lỗi thì trả kèm `raw` (cắt 2000 ký tự) để vẫn lưu được nguyên văn.
 */
export function parseNotifyBody(
  raw: string,
  contentType: string,
  query: URLSearchParams = new URLSearchParams(),
): NotifyInput | { error: string; raw: string } {
  let body: unknown;
  try {
    body = contentType.includes("text/plain")
      ? { app: query.get("app"), text: raw }
      : contentType.includes("application/x-www-form-urlencoded")
      ? Object.fromEntries(new URLSearchParams(raw))
      : JSON.parse(raw);
  } catch {
    body = null;
  }
  const res = body === null ? { error: "invalid_body" } : validateNotifyBody(body);
  return "error" in res ? { error: res.error, raw: raw.slice(0, MAX_TEXT) || "(empty)" } : res;
}

export async function sha256Hex(s: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
