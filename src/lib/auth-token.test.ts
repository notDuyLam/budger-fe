import { describe, expect, it } from "vitest";
import { isJwtUnexpired, safeRedirectPath } from "./auth-token";

const jwt = (payload: object) =>
  `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.sig`;

describe("isJwtUnexpired", () => {
  const now = 1_800_000_000_000;
  it("còn hạn thì true, hết hạn hoặc sắp hết (<10s) thì false", () => {
    expect(isJwtUnexpired(jwt({ exp: now / 1000 + 3600 }), now)).toBe(true);
    expect(isJwtUnexpired(jwt({ exp: now / 1000 - 1 }), now)).toBe(false);
    expect(isJwtUnexpired(jwt({ exp: now / 1000 + 5 }), now)).toBe(false);
  });
  it("token rỗng, sai định dạng, không có exp thì false", () => {
    for (const t of [undefined, "", "abc", "a.b.c", jwt({ sub: "x" }), jwt({ exp: "9999999999" })]) {
      expect(isJwtUnexpired(t, now)).toBe(false);
    }
  });
});

describe("safeRedirectPath", () => {
  it("giữ đường dẫn nội bộ", () => {
    expect(safeRedirectPath("/categories")).toBe("/categories");
    expect(safeRedirectPath("/transactions?tab=ai")).toBe("/transactions?tab=ai");
  });
  it("chặn redirect ra ngoài và vòng lặp về /login", () => {
    for (const r of [null, "", "https://evil.com", "//evil.com", "/\\evil.com", "/login", "/login?redirect=/x"]) {
      expect(safeRedirectPath(r)).toBe("/dashboard");
    }
  });
});
