import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/server-auth";
import { cleanAndParseJSON, validateAndNormalize, type Category } from "@/lib/ai/normalize-transaction";

// Keep track of the last known working API key index in-memory (per container lifecycle)
let currentKeyIndex = 0;

interface ChatRequest {
  message: string;
  wallets: string[];
  categories: Category[];
  partners?: string[];
}

export async function POST(request: NextRequest) {
  const denied = await requireUser(request); // M4: chỉ người đã đăng nhập mới tốn quota Gemini
  if (denied) return denied;
  try {
    const body: ChatRequest = await request.json();
    const { message, wallets, categories, partners = [] } = body;

    if (!message) {
      return NextResponse.json({ error: "Message is required", code: "EMPTY" }, { status: 400 });
    }

    // Parse API keys
    const rawKeys = process.env.GEMINI_API_KEY || "";
    const apiKeys = rawKeys
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);

    if (apiKeys.length === 0) {
      console.error("[Gemini API Error] GEMINI_API_KEY is not configured in environment variables.");
      return NextResponse.json(
        { error: "Gemini API key(s) not configured on the server.", code: "NOT_CONFIGURED" },
        { status: 500 }
      );
    }

    const result = await generateTransactionWithRotation(message, wallets, categories, partners, apiKeys);
    return NextResponse.json(result);
  } catch (error: any) {
    console.error("[Chat API Handler Error]:", error);
    // Chi tiết (kể cả phản hồi của Gemini) chỉ ở log server; người dùng nhận câu ngắn, dễ hiểu (reviewer M3 #4).
    const busy = /429|quota|RESOURCE_EXHAUSTED/i.test(String(error?.message || ""));
    return NextResponse.json(
      { error: busy ? "The AI is busy right now. Please try again in a minute." : "The AI couldn't read this. Please try again or rephrase.", code: busy ? "BUSY" : "UNREADABLE" },
      { status: 500 }
    );
  }
}

async function generateTransactionWithRotation(
  message: string,
  wallets: string[],
  categories: Category[],
  partners: string[],
  apiKeys: string[]
) {
  const numKeys = apiKeys.length;
  let attempts = 0;
  let lastError: any = null;

  const prompt = buildPrompt(message, wallets, categories, partners);
  const payload = buildGeminiPayload(prompt);

  while (attempts < numKeys) {
    const activeIndex = (currentKeyIndex + attempts) % numKeys;
    const apiKey = apiKeys[activeIndex];

    try {
      console.log(`[Gemini Rotation] Attempting parsing using API key index ${activeIndex}/${numKeys}`);

      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(12000), // 12 seconds timeout
        }
      );

      const status = response.status;
      if (!response.ok) {
        const errorText = await response.text();
        console.warn(`[Gemini Rotation] API key index ${activeIndex} failed with status ${status}: ${errorText}`);
        throw new Error(`HTTP ${status}: ${errorText}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;

      if (!rawText) {
        throw new Error("Empty response from Gemini model.");
      }

      const parsedJSON = cleanAndParseJSON(rawText);
      const validatedResult = validateAndNormalize(parsedJSON, wallets, categories, partners);

      // Success! Update global state to use this working key next time
      currentKeyIndex = activeIndex;
      console.log(`[Gemini Rotation] Success on key index ${activeIndex}. Keeping index ${activeIndex} for next calls.`);
      return validatedResult;

    } catch (err: any) {
      console.error(`[Gemini Rotation] Key index ${activeIndex} failed. Error:`, err.message || err);
      lastError = err;
      attempts++;
    }
  }

  throw new Error(`All configured Gemini API keys (${numKeys}) failed to process request. Last error: ${lastError?.message || lastError}`);
}

function buildPrompt(message: string, wallets: string[], categories: Category[], partners: string[]) {
  const walletListStr = wallets.length > 0
    ? wallets.map((w) => `- ${w}`).join("\n")
    : "- Cash"; // Fallback default
  
  const categoryListStr = categories.length > 0
    ? categories.map((c) => `- ${c.name}`).join("\n")
    : "- Dining\n- Salary"; // Fallback default

  const partnerListStr = partners.length > 0
    ? partners.map((p) => `- ${p}`).join("\n")
    : "- None";

  return `You are a professional AI Personal Finance Assistant.
Your task is to analyze the user's financial record statement (income, expenses, debt transactions, or transfers between wallets) and extract the structured data in JSON.

Here are the user's existing settings:
[AVAILABLE WALLET ACCOUNTS]
${walletListStr}

[AVAILABLE CATEGORIES]
${categoryListStr}

[AVAILABLE DEBT PARTNERS]
${partnerListStr}

[BUSINESS RULES & MAPPING CRITERIA]
1. Extract 'amount' as a positive integer number representing the transaction value in VND. 
   - Parse terms like "50k" as 50000, "100k" as 100000, "15m" or "15 triệu" or "15 tr" as 15000000.
2. Determine transaction 'type':
   - 'EXPENSE': Regular spending (e.g. food, bills, shopping).
   - 'INCOME': Regular earnings (e.g. salary, gifts).
   - 'TRANSFER': When the user transfers money between their own wallets (e.g., "chuyển 500k từ momo qua thẻ credit", "chuyển tiền từ ví A sang ví B", "transfer 1m from cash to bank"). Extract 'wallet' as the SOURCE wallet and 'to_wallet' as the DESTINATION wallet.
   - 'DEBT_LENT': When the user lends money to someone else or someone owes the user money (e.g., "cho Huy vay 500k", "Huy mượn 500k", "Huy nợ 500k", "Trân nợ 100k", "Hải nợ mình 200k").
   - 'DEBT_BORROWED': When the user borrows money from someone else or the user owes someone money (e.g., "vay anh Nam 10m", "anh Nam cho vay 10m", "nợ anh Nam 10m", "mình nợ anh Nam 10m").
   - 'DEBT_REPAYMENT': When the user repays a debt, pays back someone, or receives repayment from someone who owed them (e.g., "trả nợ anh Nam 500k", "Huy trả nợ 150k", "trả anh Nam 500k tiền nợ"). Ensure it contains active repayment/pay-back actions. Simple owing statements like "[Name] nợ [Amount]" must be classified as DEBT_LENT, and "nợ [Name] [Amount]" must be DEBT_BORROWED.
   - SOMEONE PAID ON THE USER'S BEHALF: when another person paid for something the user bought or consumed and the user now owes them (e.g., "nợ Bảo 30k tiền bánh mì", "Bảo trả hộ 30k tiền bánh mì", "Lan trả giùm tiền taxi 80k"), use type 'EXPENSE' with the category of the item, 'partner' = that person, and 'paid_on_behalf' = true. A plain cash loan without an item ("nợ anh Nam 10m", "vay Nam 2 triệu") stays 'DEBT_BORROWED' with 'paid_on_behalf' = false.
   - BEING TREATED: when someone else covered part of the bill as a treat (e.g., "ăn tối 200k, được bao 100k bởi Thư", "Thư bao 100k"), the user does NOT owe it. Use 'EXPENSE' with 'amount' = only what the user actually paid (200000 - 100000 = 100000), 'partner' = null, 'paid_on_behalf' = false, and 'note' = "<name> bao <amount>" (e.g., "Thư bao 100k").
3. Map 'wallet' to one of the [AVAILABLE WALLET ACCOUNTS] listed above. It must match exactly.
   - If the user specifies a wallet (e.g., "momo", "vcb", "cash") that matches or is close to one in the list, map to it.
   - If no specific wallet is specified or it is ambiguous, select the most likely wallet, or default to the first wallet: "${wallets[0] || 'Momo'}".
4. For TRANSFER type, also extract 'to_wallet' as the destination wallet from [AVAILABLE WALLET ACCOUNTS]. It must be different from 'wallet'.
5. Map 'category' to one of the [AVAILABLE CATEGORIES] listed above. It must match exactly. Any category can be used for either INCOME or EXPENSE transactions.
   - For DEBT_LENT, DEBT_BORROWED, DEBT_REPAYMENT, and TRANSFER, 'category' is not required and should be null or omitted.
6. Extract 'description' as a short, meaningful description of the transaction (e.g. "Highlands Coffee", "Supermarket shopping", "Salary payment", "Bus fare", "Cho Huy vay", "Vay anh Nam", "Trả nợ anh Nam", "Huy trả nợ", "Chuyển tiền Momo → Credit"). Make sure it is descriptive.
7. Extract 'partner' (Only for DEBT_LENT, DEBT_BORROWED, or DEBT_REPAYMENT):
   - Extract the name of the person (e.g. "Huy", "Nam").
   - If the name matches or is close to a name in [AVAILABLE DEBT PARTNERS], map to it exactly. Otherwise, output the raw capitalized name.
   - For standard INCOME, EXPENSE, and TRANSFER transactions, 'partner' must be null, EXCEPT an EXPENSE with 'paid_on_behalf' = true.
8. Extract 'note' ONLY if the user provides additional context (e.g. "lunch with group", "birthday party", "monthly subscription").
   - **CRITICAL RULE:** If the user statement does not contain any extra details beyond the amount, merchant, wallet or category, you must set 'note' to null or empty string. Do NOT invent a note, do NOT copy description to note.
9. Extract 'repayment_direction' (Only for DEBT_REPAYMENT):
   - 'THEY_PAY_ME' when the partner pays the user back (e.g., "Huy trả nợ 150k", "A trả tôi 50k", "Nam trả lại 200k").
   - 'I_PAY_THEM' when the user pays the partner back (e.g., "trả nợ anh Nam 500k", "tôi trả A 50k", "trả Bảo 30k").
   - For all other types set it to null.
10. Extract 'due_date' (Only for DEBT_LENT and DEBT_BORROWED):
   - Extract any due date, payback deadline or repayment date specified in the user's message (e.g. 'cuối tuần sau', 'tháng sau', 'ngày 15/10').
   - Convert relative or absolute dates to an ISO date string format (YYYY-MM-DD) based on today's local date: ${new Date().toISOString().split("T")[0]}.
   - If no payback deadline or date is specified, set 'due_date' to null.

User Input: "${message}"`;
}

function buildGeminiPayload(prompt: string) {
  return {
    contents: [
      {
        parts: [
          {
            text: prompt,
          },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          type: {
            type: "STRING",
            enum: ["INCOME", "EXPENSE", "TRANSFER", "DEBT_LENT", "DEBT_BORROWED", "DEBT_REPAYMENT"],
          },
          amount: {
            type: "INTEGER",
          },
          wallet: {
            type: "STRING",
            description: "The name of the SOURCE wallet account matched exactly from the available wallets.",
          },
          to_wallet: {
            type: "STRING",
            description: "For TRANSFER type only: the name of the DESTINATION wallet matched exactly from the available wallets. Set to null for all other types.",
          },
          category: {
            type: "STRING",
            description: "The name of the category matched exactly from the available categories. Set to null for DEBT_LENT, DEBT_BORROWED, DEBT_REPAYMENT, and TRANSFER.",
          },
          description: {
            type: "STRING",
            description: "A brief merchant or activity description (e.g. 'Gasoline', 'Lunch', 'Vay anh Nam', 'Trả nợ anh Nam', 'Chuyển tiền Momo → Credit').",
          },
          partner: {
            type: "STRING",
            description: "The name of the person being lent to, borrowed from, or repayment partner. Set to null for regular INCOME/EXPENSE/TRANSFER.",
          },
          note: {
            type: "STRING",
            description: "Any extra descriptive context, or null if no additional detail was specified.",
          },
          due_date: {
            type: "STRING",
            description: "An ISO format date string (YYYY-MM-DD) representing the payback deadline, or null if not specified. Only applicable for DEBT_LENT and DEBT_BORROWED.",
          },
          repayment_direction: {
            type: "STRING",
            enum: ["THEY_PAY_ME", "I_PAY_THEM"],
            description: "For DEBT_REPAYMENT only: THEY_PAY_ME if the partner pays the user, I_PAY_THEM if the user pays the partner. Null otherwise.",
          },
          paid_on_behalf: {
            type: "BOOLEAN",
            description: "True only for an EXPENSE that another person (the partner) paid for the user, so the user now owes them. False otherwise.",
          },
        },
        required: ["type", "amount", "wallet", "description"],
      },
    },
  };
}
