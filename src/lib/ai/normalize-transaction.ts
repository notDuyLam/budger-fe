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
  const type = allowedTypes.includes(result.type) ? result.type : "EXPENSE";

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
    if (matchedCategory) {
      category = matchedCategory.name;
    } else if (categories.length > 0) {
      category = categories[0].name;
    }
  }

  // Normalize description
  const description = (result.description || "").trim() || "Transaction";

  // Normalize partner: only map for DEBT_LENT, DEBT_BORROWED, and DEBT_REPAYMENT
  let partner: string | null = null;
  if (type === "DEBT_LENT" || type === "DEBT_BORROWED" || type === "DEBT_REPAYMENT") {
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
  if (due_date) {
    const lowerDate = due_date.toLowerCase();
    if (lowerDate === "null" || lowerDate === "undefined" || lowerDate === "none") {
      due_date = null;
    }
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
  };
}
