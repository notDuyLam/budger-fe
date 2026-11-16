// M4: kiểm tra token tại chỗ (proxy) và an toàn cho tham số redirect. Không gọi mạng.

/** true nếu chuỗi là JWT có `exp` còn hạn (chừa 10 giây lệch đồng hồ). Không xác minh chữ ký: dữ liệu vẫn do RLS / getUser bảo vệ. */
export function isJwtUnexpired(token: string | undefined | null, nowMs = Date.now()): boolean {
  if (!token) return false;
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), "=")));
    return typeof payload.exp === "number" && payload.exp * 1000 > nowMs + 10_000;
  } catch {
    return false;
  }
}

/** Chỉ nhận đường dẫn nội bộ ("/categories"), chặn "//evil.com", "https://…" và "/login" (tránh vòng lặp). */
export function safeRedirectPath(raw: string | null | undefined, fallback = "/dashboard"): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  if (raw === "/login" || raw.startsWith("/login?")) return fallback;
  return raw;
}
