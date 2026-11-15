// Mô tả hành vi HIỆN TẠI của bước chuẩn hóa kết quả AI.
// Các test "HIỆN TẠI (BUG-xxx)" ghi lại hành vi sai đã biết; sẽ đổi khi sửa bug đó.
import { describe, expect, it } from "vitest";
import { cleanAndParseJSON, validateAndNormalize, type Category } from "./normalize-transaction";

const wallets = ["Cash", "Momo", "VCB"];
const categories: Category[] = [
  { name: "Ăn uống", type: "EXPENSE" },
  { name: "Lương", type: "INCOME" },
];
const partners = ["Huy"];
const norm = (r: Record<string, unknown>) => validateAndNormalize(r, wallets, categories, partners);

describe("cleanAndParseJSON", () => {
  it("bỏ khung ```json", () => {
    expect(cleanAndParseJSON('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it("báo lỗi với JSON hỏng", () => {
    expect(() => cleanAndParseJSON("not json")).toThrow();
  });
});

describe("validateAndNormalize", () => {
  it("chi tiêu bình thường", () => {
    const r = norm({ type: "EXPENSE", amount: 20000, wallet: "momo", category: "ăn uống", description: "Bánh mì" });
    expect(r).toMatchObject({ type: "EXPENSE", amount: 20000, wallet: "Momo", category: "Ăn uống", partner: null, note: null });
  });

  it("chuyển ví: ví đích khác ví nguồn", () => {
    const r = norm({ type: "TRANSFER", amount: 500000, wallet: "Momo", to_wallet: "Momo", description: "x" });
    expect(r.wallet).toBe("Momo");
    expect(r.to_wallet).not.toBe("Momo");
  });

  it("nợ: giữ đối tác đã có, viết hoa đối tác mới, bỏ danh mục", () => {
    expect(norm({ type: "DEBT_LENT", amount: 1, wallet: "Cash", partner: "huy", category: "Ăn uống", description: "x" }))
      .toMatchObject({ partner: "Huy", category: null });
    expect(norm({ type: "DEBT_BORROWED", amount: 1, wallet: "Cash", partner: "nam", description: "x" }).partner).toBe("Nam");
  });

  it("ghi chú giả ('null', 'none', '.') bị bỏ", () => {
    for (const note of ["null", "None", ".", "  "]) {
      expect(norm({ type: "EXPENSE", amount: 1, wallet: "Cash", note, description: "x" }).note).toBeNull();
    }
  });

  it("HIỆN TẠI (BUG-007): số tiền không hợp lệ bị đổi thành 0 thay vì báo lỗi", () => {
    expect(norm({ type: "EXPENSE", amount: "abc", wallet: "Cash", description: "x" }).amount).toBe(0);
    expect(norm({ type: "EXPENSE", amount: -5, wallet: "Cash", description: "x" }).amount).toBe(0);
  });

  it("HIỆN TẠI (BUG-008): loại giao dịch lạ bị đổi thành EXPENSE", () => {
    expect(norm({ type: "GIFT", amount: 1, wallet: "Cash", description: "x" }).type).toBe("EXPENSE");
  });

  it("HIỆN TẠI (BUG-001/BUG-009): ví hoặc danh mục không khớp thì lấy cái đầu tiên", () => {
    const r = norm({ type: "EXPENSE", amount: 1, wallet: "Techcombank", category: "Xăng", description: "x" });
    expect(r.wallet).toBe("Cash");
    expect(r.category).toBe("Ăn uống");
  });
});
