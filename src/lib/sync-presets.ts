// Mẫu có sẵn cho các nguồn thông báo đã biết (Q34). Người dùng chỉ cần chọn ví (và danh mục nếu muốn).
// VCB viết theo thông báo thật (2026-12-15); HSBC, MoMo viết theo ảnh chụp, sẽ chỉnh khi có thông báo thật (S2).
import type { TemplateType } from "../../supabase/functions/_shared/templates";

export interface SyncPreset {
  label: string;
  app: string;
  template: string;
  type: TemplateType;
  priority: number;
}

export const SYNC_PRESETS: SyncPreset[] = [
  {
    label: "VCB: money out",
    app: "VCB",
    template: "{any}Số dư TK VCB {any} -{amount} VND lúc {any}. Số dư {balance} VND. Ref {ref} {merchant}",
    type: "expense",
    priority: 0,
  },
  {
    label: "VCB: money in",
    app: "VCB",
    template: "{any}Số dư TK VCB {any} +{amount} VND lúc {any}. Số dư {balance} VND. Ref {ref} {merchant}",
    type: "income",
    priority: 0,
  },
  {
    label: "HSBC credit card: spend",
    app: "HSBC",
    template:
      "{any}Thẻ tín dụng {any} đã thực hiện giao dịch VND{amount} tại {merchant} ngày {any}. Dư nợ hiện tại trên thẻ là VND{balance} và hạn mức khả dụng là {any}",
    type: "expense",
    priority: 0,
  },
  {
    label: "MoMo: received into Túi Thần Tài",
    app: "MoMo",
    template: "Nhận tiền từ {merchant} Số tiền: {amount} đ về Túi Thần Tài{any}",
    type: "income",
    priority: 1,
  },
  {
    label: "MoMo: received (other)",
    app: "MoMo",
    template: "Nhận tiền từ {merchant} Số tiền: {amount} đ về {any}",
    type: "income",
    priority: 0,
  },
];
