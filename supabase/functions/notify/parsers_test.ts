// supabase/functions/notify/parsers_test.ts
import { assertEquals } from "https://deno.land/std@0.208.0/assert/mod.ts";
import { parseNotification } from "./parsers.ts";

Deno.test("User prompt sample: Highlands Coffee expense", () => {
  const result = parseNotification(
    "Vietcombank",
    "Your account -250,000 VND at Highlands Coffee"
  );
  assertEquals(result, {
    amount: 250000,
    merchant: "Highlands Coffee",
    type: "expense",
  });
});

Deno.test("Income notification with + sign", () => {
  const result = parseNotification(
    "Vietcombank",
    "Your account +5,000,000 VND from Company ABC"
  );
  assertEquals(result, {
    amount: 5000000,
    merchant: "Company ABC",
    type: "income",
  });
});

Deno.test("Dot separator for VND thousands (1.250.000)", () => {
  const result = parseNotification(
    "Vietcombank",
    "Your account -1.250.000 VND at Apple Store"
  );
  assertEquals(result, {
    amount: 1250000,
    merchant: "Apple Store",
    type: "expense",
  });
});

Deno.test("Vietnamese format with 'tai'", () => {
  const result = parseNotification(
    "Techcombank",
    "TK 123456 -50,000 VND tai Circle K"
  );
  assertEquals(result, {
    amount: 50000,
    merchant: "Circle K",
    type: "expense",
  });
});

Deno.test("Vietcombank format with ND (Noi dung)", () => {
  const result = parseNotification(
    "VCB Digibank",
    "VCB: TK 001100... -250,000 VND. ND: Highlands Coffee"
  );
  assertEquals(result, {
    amount: 250000,
    merchant: "Highlands Coffee",
    type: "expense",
  });
});

Deno.test("Garbage text returns null", () => {
  const result = parseNotification("Vietcombank", "Ma OTP cua ban la 123456. Khong chia se cho ai.");
  assertEquals(result, null);
});

Deno.test("Empty string returns null", () => {
  const result = parseNotification("Vietcombank", "");
  assertEquals(result, null);
});
