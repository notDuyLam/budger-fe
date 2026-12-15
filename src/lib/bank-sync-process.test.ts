import { describe, expect, test, vi } from "vitest";
import { processNotification, type ProcessDb, type TemplateRow } from "../../supabase/functions/_shared/process";

const db = () => {
  const d = { setStatus: vi.fn(async () => {}), save: vi.fn(async () => "created") } satisfies ProcessDb;
  return d;
};
const tpl = (over: Partial<TemplateRow>): TemplateRow => ({
  id: "t1", app: "vcb", template: "GD -{amount} VND. Ref {ref} {merchant}", type: "expense", wallet_id: "w1", ...over,
});
const raw = (text: string, over = {}) => ({ id: "r1", app: "VCB Digibank", text, reason: null, ...over });

describe("processNotification", () => {
  test("khớp mẫu có ví: gọi hàm DB với số tiền, mã GD, mô tả", async () => {
    const d = db();
    expect(await processNotification(raw("GD -20,000 VND. Ref ABC123 Banh mi"), [tpl({})], d)).toBe("created");
    expect(d.save).toHaveBeenCalledWith({
      p_raw_id: "r1", p_template_id: "t1", p_amount: 20000, p_description: "Banh mi", p_ref: "ABC123", p_bank_balance: null,
    });
  });

  test("không mẫu nào khớp: unparsed, không ghi tiền", async () => {
    const d = db();
    expect(await processNotification(raw("Quảng cáo"), [tpl({})], d)).toBe("unparsed");
    expect(d.setStatus).toHaveBeenCalledWith("r1", "unparsed", "no matching template");
    expect(d.save).not.toHaveBeenCalled();
  });

  test("Q28: mẫu chưa gắn ví: unparsed, không ghi tiền", async () => {
    const d = db();
    expect(await processNotification(raw("GD -20,000 VND. Ref A x"), [tpl({ wallet_id: null })], d)).toBe("unparsed");
    expect(d.setStatus).toHaveBeenCalledWith("r1", "unparsed", "template has no wallet", "t1");
    expect(d.save).not.toHaveBeenCalled();
  });

  test("mẫu bỏ qua: ignored", async () => {
    const d = db();
    const ign = tpl({ id: "t2", template: "{any}OTP{any}", type: "ignore", wallet_id: null });
    expect(await processNotification(raw("Ma OTP la 123456"), [ign], d)).toBe("ignored");
    expect(d.setStatus).toHaveBeenCalledWith("r1", "ignored", "ignore template", "t2");
  });

  test("BUG-034: thông báo body hỏng không bao giờ đem áp mẫu", async () => {
    const d = db();
    const r = raw("app=VCB&text=GD -20,000 VND. Ref A x", { app: "(invalid)", reason: "invalid_body" });
    expect(await processNotification(r, [tpl({ app: "in", template: "{any}-{amount}{any}" })], d)).toBe("skipped");
    expect(d.save).not.toHaveBeenCalled();
    expect(d.setStatus).not.toHaveBeenCalled();
  });

  test("số tiền đọc không chắc (đuôi .50): không ghi tiền", async () => {
    const d = db();
    expect(await processNotification(raw("GD -20,000.50 VND. Ref A x"), [tpl({})], d)).toBe("unparsed");
    expect(d.save).not.toHaveBeenCalled();
  });
});
