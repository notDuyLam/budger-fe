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

  it("due_date: chỉ giữ YYYY-MM-DD có thật (reviewer M3 #5)", () => {
    const d = (due_date: unknown) => norm({ type: "DEBT_LENT", amount: 1, wallet: "Cash", partner: "Huy", description: "x", due_date }).due_date;
    expect(d("2026-11-30")).toBe("2026-11-30");
    for (const bad of ["cuối tuần sau", "null", "2026-02-30", "2026-13-01", "30/11/2026", ""]) expect(d(bad)).toBeNull();
  });

  it("trả nợ: giữ chiều trả hợp lệ, bỏ giá trị lạ", () => {
    expect(norm({ type: "DEBT_REPAYMENT", amount: 1, wallet: "Cash", partner: "huy", repayment_direction: "THEY_PAY_ME", description: "x" }))
      .toMatchObject({ repayment_direction: "THEY_PAY_ME", partner: "Huy" });
    expect(norm({ type: "DEBT_REPAYMENT", amount: 1, wallet: "Cash", partner: "huy", repayment_direction: "SIDEWAYS", description: "x" }).repayment_direction)
      .toBeNull();
    expect(norm({ type: "EXPENSE", amount: 1, wallet: "Cash", repayment_direction: "I_PAY_THEM", description: "x" }).repayment_direction).toBeNull();
  });

  it("Q21: chi tiêu do người khác trả hộ giữ đối tác; thiếu đối tác thì không tính là trả hộ", () => {
    expect(norm({ type: "EXPENSE", amount: 30000, wallet: "Cash", category: "Ăn uống", partner: "bảo", paid_on_behalf: true, description: "Bánh mì" }))
      .toMatchObject({ type: "EXPENSE", paid_on_behalf: true, partner: "Bảo", category: "Ăn uống" });
    expect(norm({ type: "EXPENSE", amount: 30000, wallet: "Cash", paid_on_behalf: true, description: "Bánh mì" }))
      .toMatchObject({ paid_on_behalf: false, partner: null });
    expect(norm({ type: "EXPENSE", amount: 1, wallet: "Cash", partner: "bảo", description: "x" }).partner).toBeNull();
  });

  it("BUG-007: số tiền không hợp lệ thành 0; thẻ AI coi 0 là lỗi và khóa Lưu (E2E: AI trả nợ không có khoản nợ)", () => {
    expect(norm({ type: "EXPENSE", amount: "abc", wallet: "Cash", description: "x" }).amount).toBe(0);
    expect(norm({ type: "EXPENSE", amount: -5, wallet: "Cash", description: "x" }).amount).toBe(0);
  });

  it("BUG-008: loại giao dịch lạ thì có câu lỗi (thẻ khóa Lưu); loại đúng thì không", () => {
    const r = norm({ type: "GIFT", amount: 1, wallet: "Cash", description: "x" });
    expect(r.error).toMatch(/couldn't tell what kind/);
    expect(norm({ type: "INCOME", amount: 1, wallet: "Cash", description: "x" }).error).toBeNull();
  });

  it("BUG-001: ví không khớp thì tạm lấy ví đầu tiên nhưng đánh dấu là đoán; khớp thì không", () => {
    const r = norm({ type: "EXPENSE", amount: 1, wallet: "Techcombank", description: "x" });
    expect(r).toMatchObject({ wallet: "Cash", wallet_guessed: true });
    expect(norm({ type: "EXPENSE", amount: 1, wallet: "cash", description: "x" }).wallet_guessed).toBe(false);
  });

  it("BUG-009: danh mục không khớp thì để trống, không lấy danh mục đầu tiên", () => {
    expect(norm({ type: "EXPENSE", amount: 1, wallet: "Cash", category: "Xăng", description: "x" }).category).toBeNull();
  });
});
