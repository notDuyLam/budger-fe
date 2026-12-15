// Test bộ máy mẫu bóc tách (supabase/functions/_shared/templates.ts), chạy bằng Vitest.
import { expect, test } from "vitest";
import { applyTemplate, matchTemplates, parseVnd, validateTemplate } from "./templates";

const assertEquals = (a: unknown, b: unknown) => expect(a).toEqual(b);
const assertNotEquals = (a: unknown, b: unknown) => expect(a).not.toEqual(b);

test("Example 1: Highlands Coffee expense", () => {
  const template = "Your account -{amount} VND at {merchant}";
  const text = "Your account -250,000 VND at Highlands Coffee";
  const result = applyTemplate(template, "expense", "Vietcombank", text);

  assertEquals(result, {
    amount: 250000,
    merchant: "Highlands Coffee",
    type: "expense",
  });
});

test("Example 2: Techcombank with {any}", () => {
  const template = "GD: -{amount} VND {any} tai {merchant}. So du: {any}";
  const text = "GD: -50,000 VND 03/10/2026 tai Pho 24. So du: 2,300,000 VND";
  const result = applyTemplate(template, "expense", "Techcombank", text);

  assertEquals(result, {
    amount: 50000,
    merchant: "Pho 24",
    type: "expense",
  });
});

test("Dot-separated amount (1.250.000)", () => {
  const template = "TK 123 -{amount} VND tai {merchant}";
  const text = "TK 123 -1.250.000 VND tai Apple Store";
  const result = applyTemplate(template, "expense", "Vietcombank", text);

  assertEquals(result, {
    amount: 1250000,
    merchant: "Apple Store",
    type: "expense",
  });
});

test("Special regex characters like '(' and '+' in template", () => {
  const template = "TK (VND) +{amount} tu {merchant} [auto-sync]";
  const text = "TK (VND) +5,000,000 tu Cong Ty ABC [auto-sync]";
  const result = applyTemplate(template, "income", "MBBank", text);

  assertEquals(result, {
    amount: 5000000,
    merchant: "Cong Ty ABC",
    type: "income",
  });
});

test("Missing {merchant} defaults to appName", () => {
  const template = "Account balance changed by -{amount} VND";
  const text = "Account balance changed by -100,000 VND";
  const result = applyTemplate(template, "expense", "Momo", text);

  assertEquals(result, {
    amount: 100000,
    merchant: "Momo",
    type: "expense",
  });
});

test("Template without {amount} returns validation error", () => {
  const template = "Your account at {merchant}";
  const error = validateTemplate(template, "expense");

  assertNotEquals(error, null);
  assertEquals(error, "Template must contain exactly one {amount} placeholder");
});

test("Text that does not match returns null", () => {
  const template = "Your account -{amount} VND at {merchant}";
  const text = "Unrelated notification message without numbers";
  const result = applyTemplate(template, "expense", "Vietcombank", text);

  assertEquals(result, null);
});

test("Garbage input returns null without throwing", () => {
  const template = "Your account -{amount} VND at {merchant}";
  assertEquals(applyTemplate(template, "expense", "Bank", ""), null);
  assertEquals(applyTemplate("", "expense", "Bank", "some text"), null);
  assertEquals(applyTemplate(null as unknown as string, "expense", "Bank", "some text"), null);
  assertEquals(applyTemplate(template, "expense", "Bank", null as unknown as string), null);
});

test("Change 1: Ignore template validation passes without {amount}", () => {
  const template = "Your OTP is {any}. Do not share it.";
  const error = validateTemplate(template, "ignore");
  assertEquals(error, null);
});

test("Change 1: Ignore template returns { ignored: true } on match", () => {
  const template = "Your OTP is {any}. Do not share it.";
  const text = "Your OTP is 123456. Do not share it.";
  const result = applyTemplate(template, "ignore", "Vietcombank", text);
  assertEquals(result, { ignored: true });
});

test("Change 1: Ignore template returns null on non-match", () => {
  const template = "Your OTP is {any}. Do not share it.";
  const text = "Your account -250,000 VND at Highlands Coffee";
  const result = applyTemplate(template, "ignore", "Vietcombank", text);
  assertEquals(result, null);
});

test("Change 3: Template with leading {any} matches prefix like [VCB]", () => {
  const template = "{any} Your account -{amount} VND at {merchant}";
  const text = "[VCB] Your account -250,000 VND at Highlands Coffee";
  const result = applyTemplate(template, "expense", "Vietcombank", text);
  assertEquals(result, {
    amount: 250000,
    merchant: "Highlands Coffee",
    type: "expense",
  });
});

// ---- S2: đọc số tiền (BUG-032), {balance}, {ref}, chọn mẫu ----

test.each([
  ["5,100,000", 5_100_000],
  ["114.000", 114_000],
  ["5,100,000.00", 5_100_000],
  ["5.100.000,00", 5_100_000],
  ["9,000", 9_000],
  ["-482,598", -482_598],
])("parseVnd(%s) = %d", (raw, n) => expect(parseVnd(raw)).toBe(n));

test.each(["5,100,000.50", "abc", "", "1,2a"])("parseVnd(%s) = null (không đoán)", (raw) => {
  expect(parseVnd(raw)).toBeNull();
});

test("BUG-032: số tiền có đuôi .00 không bị nhân 100", () => {
  expect(applyTemplate("GD -{amount} VND", "expense", "X", "GD -5,100,000.00 VND")).toMatchObject({ amount: 5_100_000 });
});

test("đuôi thập phân khác 00 thì không khớp (không đoán)", () => {
  expect(applyTemplate("GD -{amount} VND", "expense", "X", "GD -5,100,000.50 VND")).toBeNull();
});

test("{balance} và {ref} được tách", () => {
  const r = applyTemplate(
    "{any}Số dư TK VCB {any} +{amount} VND lúc {any}. Số dư {balance} VND. Ref {ref} {merchant}",
    "income",
    "VCB Digibank",
    "Thông báo VCB Số dư TK VCB 1030xxx807 +6,300 VND lúc 15-12-2026 23:40:19. Số dư 3,088,898 VND. Ref 162210995180-NGUYEN A chuyen tien qua MoMo",
  );
  expect(r).toEqual({ amount: 6300, type: "income", balance: 3_088_898, ref: "162210995180-NGUYEN", merchant: "A chuyen tien qua MoMo" });
});

test("validateTemplate: placeholder lạ, trùng {ref}", () => {
  expect(validateTemplate("{amount} {foo}", "expense")).toMatch(/Unknown placeholder/);
  expect(validateTemplate("{amount} {ref} {ref}", "expense")).toMatch(/more than one \{ref\}/);
});

test("matchTemplates: lọc theo tên app, mẫu đầu tiên khớp thắng", () => {
  const ts = [
    { id: 1, app: "momo", template: "{any}", type: "ignore" as const },
    { id: 2, app: "vcb", template: "GD -{amount}", type: "expense" as const },
    { id: 3, app: "vcb", template: "GD {any}", type: "ignore" as const },
  ];
  expect(matchTemplates(ts, "VCB Digibank", "GD -10,000")?.template.id).toBe(2);
  expect(matchTemplates(ts, "VCB Digibank", "GD +10,000")?.template.id).toBe(3);
  expect(matchTemplates(ts, "Zalopay", "GD -10,000")).toBeNull();
});

test.each(["20.5", "12,5", "1,23,456", "1,000.000", "99999999999999"])("review S2: parseVnd(%s) mơ hồ hoặc quá lớn = null", (raw) => {
  expect(parseVnd(raw)).toBeNull();
});
test.each([["20000", 20_000], ["1,000", 1_000]])("review S2: parseVnd(%s) = %d", (raw, n) => expect(parseVnd(raw)).toBe(n));
