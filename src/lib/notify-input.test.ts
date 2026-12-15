import { describe, expect, test } from "vitest";
import { parseNotifyBody, sha256Hex, validateNotifyBody } from "../../supabase/functions/_shared/notify-input";

describe("validateNotifyBody", () => {
  test("ghép title + text, bỏ khoảng trắng hai đầu", () => {
    expect(validateNotifyBody({ app: " MoMo ", title: "Nhận tiền từ A ", text: " Số tiền: 114.000 đ" })).toEqual({
      app: "MoMo",
      fullText: "Nhận tiền từ A Số tiền: 114.000 đ",
    });
  });

  test("không có title thì chỉ lấy text", () => {
    expect(validateNotifyBody({ app: "VCB", text: "Số dư TK VCB -5,100,000 VND" })).toEqual({
      app: "VCB",
      fullText: "Số dư TK VCB -5,100,000 VND",
    });
  });

  test.each([
    [null, "invalid_body"],
    ["text", "invalid_body"],
    [{ text: "x" }, "invalid_app"],
    [{ app: "  ", text: "x" }, "invalid_app"],
    [{ app: "a".repeat(101), text: "x" }, "invalid_app"],
    [{ app: "VCB" }, "invalid_text"],
    [{ app: "VCB", text: "x".repeat(2001) }, "invalid_text"],
    [{ app: "VCB", text: "x", title: 5 }, "invalid_title"],
  ])("từ chối %j", (body, error) => {
    expect(validateNotifyBody(body)).toEqual({ error });
  });
});

test("sha256Hex khớp giá trị chuẩn (giống sha256() của Postgres trong rotate_sync_key)", async () => {
  expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

describe("parseNotifyBody", () => {
  test("form: dấu \" và & trong nội dung vẫn đúng", () => {
    const raw = new URLSearchParams({ app: "VCB", text: 'ND: "an trua" & cafe' }).toString();
    expect(parseNotifyBody(raw, "application/x-www-form-urlencoded; charset=UTF-8")).toEqual({
      app: "VCB",
      fullText: 'ND: "an trua" & cafe',
    });
  });

  test("text/plain: nguyên văn giữ dấu + & \" và xuống dòng, app lấy từ query", () => {
    const raw = 'Số dư TK VCB +500,000 VND\nND: "an trua" & cafe 100%';
    expect(parseNotifyBody(raw, "text/plain; charset=utf-8", new URLSearchParams("app=VCB%20Digibank"))).toEqual({
      app: "VCB Digibank",
      fullText: raw,
    });
  });

  test("text/plain thiếu app: lỗi kèm nguyên văn để lưu", () => {
    expect(parseNotifyBody("x", "text/plain")).toEqual({ error: "invalid_app", raw: "x" });
  });

  test("JSON hợp lệ", () => {
    expect(parseNotifyBody('{"app":"MoMo","text":"x"}', "application/json")).toEqual({ app: "MoMo", fullText: "x" });
  });

  test("JSON vỡ vì dấu \" chưa escape: trả lỗi kèm nguyên văn để lưu", () => {
    const raw = '{"app":"VCB","text":"ND: "an trua""}';
    expect(parseNotifyBody(raw, "application/json")).toEqual({ error: "invalid_body", raw });
  });

  test("body rỗng", () => {
    expect(parseNotifyBody("", "application/json")).toEqual({ error: "invalid_body", raw: "(empty)" });
  });
});
