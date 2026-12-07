import { describe, expect, it } from "vitest";
import { aiErrorMessage } from "./error-message";

describe("aiErrorMessage", () => {
  it("mỗi loại lỗi có câu riêng, dễ hiểu", () => {
    expect(aiErrorMessage({ network: true })).toMatch(/internet connection/);
    expect(aiErrorMessage({ status: 401 })).toMatch(/session has expired/);
    expect(aiErrorMessage({ status: 500, code: "BUSY" })).toMatch(/busy/);
    expect(aiErrorMessage({ status: 400, code: "EMPTY" })).toMatch(/lunch 30k/);
    expect(aiErrorMessage({ status: 500, code: "NOT_CONFIGURED" })).toMatch(/isn't set up/);
  });

  it("lỗi lạ hoặc không có mã: câu chung, gợi ý viết lại hoặc nhập tay, không lộ chữ kỹ thuật", () => {
    for (const f of [{ status: 500 }, { status: 502, code: "WHATEVER" }, {}]) {
      const m = aiErrorMessage(f);
      expect(m).toMatch(/couldn't understand/);
      expect(m).toMatch(/History tab/);
      expect(m).not.toMatch(/Error|HTTP|Gemini|❌/);
    }
  });
});
