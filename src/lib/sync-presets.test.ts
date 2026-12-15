// N1 (một phần): mẫu có sẵn chạy đúng trên thông báo đã biết. Số tài khoản/tên người đã che.
import { describe, expect, test } from "vitest";
import { matchTemplates, validateTemplate } from "../../supabase/functions/_shared/templates";
import { SYNC_PRESETS } from "./sync-presets";

const presets = SYNC_PRESETS.map((p, i) => ({ ...p, id: String(i) })).sort((a, b) => b.priority - a.priority);
const run = (app: string, text: string) => {
  const m = matchTemplates(presets, app, text);
  return m && { label: m.template.label, ...m.result };
};

describe("mẫu có sẵn", () => {
  test("mọi mẫu hợp lệ", () => {
    for (const p of SYNC_PRESETS) expect(validateTemplate(p.template, p.type), p.label).toBeNull();
  });

  test("VCB tiền vào (thông báo thật 2026-12-15, có tiêu đề)", () => {
    expect(
      run(
        "VCB Digibank",
        "Thông báo VCB Số dư TK VCB 1030xxx807 +6,300 VND lúc 15-12-2026 23:40:19. Số dư 3,088,898 VND. Ref 162210995180-NGUYEN A chuyen tien qua MoMo-CHUYEN TIEN-OQCH000R0Yrd-MOMO162210995180MOMO#SP#0200970422",
      ),
    ).toMatchObject({ label: "VCB: money in", type: "income", amount: 6300, balance: 3_088_898, ref: "162210995180-NGUYEN" });
  });

  test("VCB tiền ra (ảnh 2026-12-08)", () => {
    expect(
      run(
        "VCB Digibank",
        "Số dư TK VCB 1030xxx807 -5,100,000 VND lúc 08-12-2026 11:08:38. Số dư 482,598 VND. Ref MBVCB.17420774579.NGUYEN A chuyen tien.CT tu 1030xxx807 toi 437841...3691 NGUYEN A tai HSBC",
      ),
    ).toMatchObject({ label: "VCB: money out", type: "expense", amount: 5_100_000, balance: 482_598, ref: "MBVCB.17420774579.NGUYEN" });
  });

  test("HSBC quẹt thẻ (ảnh 2026-12-06)", () => {
    expect(
      run(
        "HSBC VN",
        "Giao dịch thẻ tín dụng Thẻ tín dụng X3691 đã thực hiện giao dịch VND9,000 tại Grab* A-ASTOENGGX4R84AV ngày 06/12/2026. Dư nợ hiện tại trên thẻ là VND5,161,939 và hạn mức khả dụng là VND12,838,061",
      ),
    ).toMatchObject({ type: "expense", amount: 9000, balance: 5_161_939, merchant: "Grab* A-ASTOENGGX4R84AV" });
  });

  test("MoMo nhận tiền vào Túi Thần Tài thắng mẫu chung", () => {
    expect(
      run("MoMo", "Nhận tiền từ Nguyễn Văn A Số tiền: 114.000 đ về Túi Thần Tài. Vào Chat để phản hồi nhanh nhé."),
    ).toMatchObject({ label: "MoMo: received into Túi Thần Tài", type: "income", amount: 114_000, merchant: "Nguyễn Văn A" });
  });

  test("thông báo lạ không khớp mẫu nào", () => {
    expect(run("VCB Digibank", "Ưu đãi hoàn tiền 10% khi thanh toán QR")).toBeNull();
  });
});
