// Đọc và chuẩn hóa kết quả JSON do Gemini trả về cho tính năng AI tạo giao dịch.
// Tách khỏi src/app/api/chat/route.ts (2026-11-15) để test được; hành vi giữ nguyên.

export interface Category {
  name: string;
  type: "INCOME" | "EXPENSE";
}

export function cleanAndParseJSON(text: string) {
  let cleaned = text.trim();
  if (cleaned.startsWith("```json")) {
    cleaned = cleaned.substring(7);
  }
  if (cleaned.endsWith("```")) {
    cleaned = cleaned.substring(0, cleaned.length - 3);
  }
  cleaned = cleaned.trim();
  return JSON.parse(cleaned);
}

// Dữ liệu thô từ AI chưa có kiểu; sẽ thay bằng Zod schema khi sửa BUG-007/BUG-008.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function validateAndNormalize(result: any, wallets: string[], categories: Category[], partners: string[]) {
  // Normalize type
  const allowedTypes = ["INCOME", "EXPENSE", "TRANSFER", "DEBT_LENT", "DEBT_BORROWED", "DEBT_REPAYMENT"];
  // BUG-008: loại lạ không được âm thầm thành Chi. Giữ EXPENSE cho các bước sau, nhưng trả `error` để thẻ khóa nút Lưu.
  const typeKnown = allowedTypes.includes(result.type);
  const type = typeKnown ? result.type : "EXPENSE";
  const error: string | null = typeKnown
    ? null
    : `I couldn't tell what kind of transaction this is. Try e.g. "spent 50k on lunch" or "got 2tr salary".`;

  // Normalize amount
  let amount = typeof result.amount === "number" ? result.amount : parseInt(result.amount, 10);
  if (isNaN(amount) || amount < 0) {
    amount = 0;
  }

  // Normalize wallet: find closest match or default
  let wallet = (result.wallet || "").trim();
  const matchedWallet = wallets.find(
    (w) => w.toLowerCase() === wallet.toLowerCase()
  );
  // BUG-001: câu chat không nói ví (hoặc nói ví không có) thì tạm lấy ví đầu tiên, nhưng đánh dấu là đoán để thẻ cho đổi.
  const wallet_guessed = !matchedWallet && wallets.length > 0;
  if (matchedWallet) {
    wallet = matchedWallet;
  } else if (wallets.length > 0) {
    wallet = wallets[0];
  }

  // Normalize to_wallet: only for TRANSFER
  let to_wallet: string | null = null;
  if (type === "TRANSFER") {
    const rawToWallet = (result.to_wallet || "").trim();
    if (rawToWallet) {
      const matchedToWallet = wallets.find(
        (w) => w.toLowerCase() === rawToWallet.toLowerCase()
      );
      to_wallet = matchedToWallet || (wallets.length > 1 ? wallets[1] : wallets[0]);
    } else if (wallets.length > 1) {
      to_wallet = wallets[1];
    }
    // Ensure source and destination are different
    if (to_wallet === wallet && wallets.length > 1) {
      to_wallet = wallets.find(w => w !== wallet) || wallets[0];
    }
  }

  // Normalize category: only map for INCOME and EXPENSE
  let category: string | null = null;
  if (type === "INCOME" || type === "EXPENSE") {
    const rawCategory = (result.category || "").trim();
    const matchedCategory = categories.find(
      (c) => c.name.toLowerCase() === rawCategory.toLowerCase()
    );
    // BUG-009: không khớp thì để trống, không lấy danh mục đầu tiên (có thể là danh mục Thu cho một khoản Chi).
    if (matchedCategory) {
      category = matchedCategory.name;
    }
  }

  // Normalize description
  const description = (result.description || "").trim() || "Transaction";

  // "Người khác trả hộ" (Q21): chỉ có nghĩa với EXPENSE có đối tác ("nợ Bảo 30k tiền bánh mì").
  const paid_on_behalf = type === "EXPENSE" && result.paid_on_behalf === true && !!String(result.partner || "").trim();

  // Chiều trả nợ (spec debts.md): THEY_PAY_ME = đối tác trả mình, I_PAY_THEM = mình trả đối tác. Không rõ thì null.
  const repayment_direction: "THEY_PAY_ME" | "I_PAY_THEM" | null =
    type === "DEBT_REPAYMENT" && (result.repayment_direction === "THEY_PAY_ME" || result.repayment_direction === "I_PAY_THEM")
      ? result.repayment_direction
      : null;

  // Normalize partner: map for debt types, and for EXPENSE paid on the user's behalf
  let partner: string | null = null;
  if (type === "DEBT_LENT" || type === "DEBT_BORROWED" || type === "DEBT_REPAYMENT" || paid_on_behalf) {
    const rawPartner = (result.partner || "").trim();
    if (rawPartner) {
      const matchedPartner = partners.find(
        (p) => p.toLowerCase() === rawPartner.toLowerCase()
      );
      partner = matchedPartner || rawPartner.charAt(0).toUpperCase() + rawPartner.slice(1);
    }
  }

  // Normalize note: filter out placeholders like "null", "undefined", ".", "none", etc.
  let note = result.note && String(result.note).trim() ? String(result.note).trim() : null;
  if (note) {
    const lowerNote = note.toLowerCase();
    if (
      lowerNote === "null" ||
      lowerNote === "undefined" ||
      lowerNote === "none" ||
      lowerNote === "." ||
      lowerNote === ""
    ) {
      note = null;
    }
  }

  // Normalize due_date
  let due_date = result.due_date && String(result.due_date).trim() ? String(result.due_date).trim() : null;
  // Chỉ nhận YYYY-MM-DD là ngày có thật; còn lại ("null", "cuối tuần sau", "2026-02-30") bỏ đi để thẻ vẫn lưu được.
  if (due_date) {
    const t = /^\d{4}-\d{2}-\d{2}$/.test(due_date) ? Date.parse(`${due_date}T00:00:00Z`) : NaN;
    if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== due_date) due_date = null;
  }

  return {
    type,
    amount,
    wallet,
    to_wallet,
    category,
    description,
    partner,
    note,
    due_date,
    repayment_direction,
    paid_on_behalf,
    wallet_guessed,
    error,
  };
}
