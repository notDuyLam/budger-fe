// supabase/functions/_shared/templates_test.ts
import { assertEquals, assertNotEquals } from "https://deno.land/std@0.208.0/assert/mod.ts";
import { applyTemplate, validateTemplate } from "./templates.ts";

Deno.test("Example 1: Highlands Coffee expense", () => {
  const template = "Your account -{amount} VND at {merchant}";
  const text = "Your account -250,000 VND at Highlands Coffee";
  const result = applyTemplate(template, "expense", "Vietcombank", text);

  assertEquals(result, {
    amount: 250000,
    merchant: "Highlands Coffee",
    type: "expense",
  });
});

Deno.test("Example 2: Techcombank with {any}", () => {
  const template = "GD: -{amount} VND {any} tai {merchant}. So du: {any}";
  const text = "GD: -50,000 VND 03/10/2026 tai Pho 24. So du: 2,300,000 VND";
  const result = applyTemplate(template, "expense", "Techcombank", text);

  assertEquals(result, {
    amount: 50000,
    merchant: "Pho 24",
    type: "expense",
  });
});

Deno.test("Dot-separated amount (1.250.000)", () => {
  const template = "TK 123 -{amount} VND tai {merchant}";
  const text = "TK 123 -1.250.000 VND tai Apple Store";
  const result = applyTemplate(template, "expense", "Vietcombank", text);

  assertEquals(result, {
    amount: 1250000,
    merchant: "Apple Store",
    type: "expense",
  });
});

Deno.test("Special regex characters like '(' and '+' in template", () => {
  const template = "TK (VND) +{amount} tu {merchant} [auto-sync]";
  const text = "TK (VND) +5,000,000 tu Cong Ty ABC [auto-sync]";
  const result = applyTemplate(template, "income", "MBBank", text);

  assertEquals(result, {
    amount: 5000000,
    merchant: "Cong Ty ABC",
    type: "income",
  });
});

Deno.test("Missing {merchant} defaults to appName", () => {
  const template = "Account balance changed by -{amount} VND";
  const text = "Account balance changed by -100,000 VND";
  const result = applyTemplate(template, "expense", "Momo", text);

  assertEquals(result, {
    amount: 100000,
    merchant: "Momo",
    type: "expense",
  });
});

Deno.test("Template without {amount} returns validation error", () => {
  const template = "Your account at {merchant}";
  const error = validateTemplate(template, "expense");

  assertNotEquals(error, null);
  assertEquals(error, "Template must contain exactly one {amount} placeholder");
});

Deno.test("Text that does not match returns null", () => {
  const template = "Your account -{amount} VND at {merchant}";
  const text = "Unrelated notification message without numbers";
  const result = applyTemplate(template, "expense", "Vietcombank", text);

  assertEquals(result, null);
});

Deno.test("Garbage input returns null without throwing", () => {
  const template = "Your account -{amount} VND at {merchant}";
  assertEquals(applyTemplate(template, "expense", "Bank", ""), null);
  assertEquals(applyTemplate("", "expense", "Bank", "some text"), null);
  assertEquals(applyTemplate(null as unknown as string, "expense", "Bank", "some text"), null);
  assertEquals(applyTemplate(template, "expense", "Bank", null as unknown as string), null);
});

Deno.test("Change 1: Ignore template validation passes without {amount}", () => {
  const template = "Your OTP is {any}. Do not share it.";
  const error = validateTemplate(template, "ignore");
  assertEquals(error, null);
});

Deno.test("Change 1: Ignore template returns { ignored: true } on match", () => {
  const template = "Your OTP is {any}. Do not share it.";
  const text = "Your OTP is 123456. Do not share it.";
  const result = applyTemplate(template, "ignore", "Vietcombank", text);
  assertEquals(result, { ignored: true });
});

Deno.test("Change 1: Ignore template returns null on non-match", () => {
  const template = "Your OTP is {any}. Do not share it.";
  const text = "Your account -250,000 VND at Highlands Coffee";
  const result = applyTemplate(template, "ignore", "Vietcombank", text);
  assertEquals(result, null);
});

Deno.test("Change 3: Template with leading {any} matches prefix like [VCB]", () => {
  const template = "{any} Your account -{amount} VND at {merchant}";
  const text = "[VCB] Your account -250,000 VND at Highlands Coffee";
  const result = applyTemplate(template, "expense", "Vietcombank", text);
  assertEquals(result, {
    amount: 250000,
    merchant: "Highlands Coffee",
    type: "expense",
  });
});
