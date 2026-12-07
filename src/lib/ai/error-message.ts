// Câu báo lỗi thân thiện cho trợ lý AI: nói rõ chuyện gì xảy ra và người dùng nên làm gì tiếp.
// Chi tiết kỹ thuật chỉ nằm ở log; không bao giờ hiện thông báo thô của Gemini hay của trình duyệt.

/** Mã lỗi do /api/chat trả về trong trường `code`. */
export type AiErrorCode = "BUSY" | "UNREADABLE" | "NOT_CONFIGURED" | "EMPTY";

export interface AiFailure {
  /** Không tới được server (mất mạng, server tắt). */
  network?: boolean;
  status?: number;
  code?: string;
}

const MANUAL = "You can also add it yourself in the History tab (Add button).";

export function aiErrorMessage(f: AiFailure): string {
  if (f.network) return `Can't reach the AI right now. Check your internet connection and try again. ${MANUAL}`;
  if (f.status === 401) return "Your session has expired. Please refresh the page or sign in again.";
  switch (f.code) {
    case "BUSY":
      return `The AI is busy right now. Please wait a minute and try again. ${MANUAL}`;
    case "EMPTY":
      return 'Type what you spent or received, for example "lunch 30k" or "salary 15tr to Bank".';
    case "NOT_CONFIGURED":
      return `The AI isn't set up on the server yet. ${MANUAL}`;
    default:
      return `Sorry, I couldn't understand that. Try saying it differently, for example "coffee 45k from Cash". ${MANUAL}`;
  }
}
