"use client";

// Mẫu bóc tách của màn Bank Sync (S2). Đọc/ghi parser_templates qua anon key + RLS.
// Có xem trước kết quả trên một thông báo mẫu, để tạo mẫu nhanh và chắc chắn trước khi lưu.
import React, { useCallback, useEffect, useState } from "react";
import { Edit2, FileCode, Loader2, Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { Select } from "@/components/ui/select";
import { customToast } from "@/components/ui/custom-toast";
import { SYNC_PRESETS } from "@/lib/sync-presets";
import { applyTemplate, validateTemplate, type TemplateType } from "@/lib/templates";

interface Template {
  id: string;
  app: string;
  template: string;
  type: TemplateType;
  wallet_id: string | null;
  category_id: string | null;
  priority: number;
  enabled: boolean;
}
interface Named { id: string; name: string; type?: string }

export interface TemplateDraft { app: string; template: string }

const EMPTY = { app: "", template: "", type: "expense" as TemplateType, wallet_id: "", category_id: "", priority: 0, enabled: true };
const DB_ERRORS: Record<string, string> = {
  WALLET_NOT_OWNED: "That wallet is not yours.",
  CATEGORY_NOT_OWNED: "That category is not yours.",
  CATEGORY_TYPE_MISMATCH: "Pick an expense category for an expense template (income for income).",
};
const input = "w-full bg-background border border-border rounded-xl py-2 px-3 text-xs text-foreground focus:outline-none font-semibold";
const label = "text-[9px] font-bold text-muted-foreground uppercase tracking-wider block";

export default function TemplatesSection({ draft, onSaved }: { draft: (TemplateDraft & { key: number }) | null; onSaved: () => void }) {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [wallets, setWallets] = useState<Named[]>([]);
  const [categories, setCategories] = useState<Named[]>([]);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sample, setSample] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const [t, w, c] = await Promise.all([
      supabase.from("parser_templates").select("*").order("priority", { ascending: false }).order("created_at"),
      supabase.from("wallets").select("id, name").order("sort_order", { ascending: true, nullsFirst: false }).order("created_at"),
      supabase.from("categories").select("id, name, type").order("name"),
    ]);
    if (t.error || w.error || c.error) customToast.error("Failed to load templates.");
    setTemplates((t.data as Template[]) ?? []);
    setWallets(w.data ?? []);
    setCategories(c.data ?? []);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải dữ liệu lần đầu
    load();
  }, [load]);

  // "Make template" từ một thông báo: điền sẵn tên app và nguyên văn để người dùng sửa thành mẫu.
  useEffect(() => {
    if (!draft) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- đồng bộ form với thông báo được chọn
    setForm({ ...EMPTY, app: draft.app, template: draft.template });
    setSample(draft.template);
    setEditingId(null);
  }, [draft]);

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }));
  const error = form.template ? validateTemplate(form.template, form.type) : null;
  const preview = sample && !error ? applyTemplate(form.template, form.type, form.app, sample) : null;
  const needsWallet = form.type !== "ignore";

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.app.trim() || !form.template.trim() || error) return customToast.error(error || "App and template are required.");
    if (needsWallet && !form.wallet_id) return customToast.error("Pick the wallet this template records into.");
    const row = {
      app: form.app.trim(),
      template: form.template.trim(),
      type: form.type,
      wallet_id: needsWallet ? form.wallet_id : null,
      category_id: needsWallet && form.category_id ? form.category_id : null,
      priority: form.priority,
      enabled: form.enabled,
    };
    setSaving(true);
    const { error: dbErr } = editingId
      ? await supabase.from("parser_templates").update(row).eq("id", editingId)
      : await supabase.from("parser_templates").insert(row);
    setSaving(false);
    if (dbErr) return customToast.error(DB_ERRORS[dbErr.message] ?? "Could not save the template.");
    customToast.success("Template saved. Processing waiting notifications…");
    setForm(EMPTY);
    setEditingId(null);
    await load();
    onSaved();
  };

  const remove = async (id: string) => {
    const { error: dbErr } = await supabase.from("parser_templates").delete().eq("id", id);
    if (dbErr) return customToast.error("Could not delete the template.");
    setTemplates((ts) => ts.filter((t) => t.id !== id));
  };

  const toggle = async (t: Template) => {
    const { error: dbErr } = await supabase.from("parser_templates").update({ enabled: !t.enabled }).eq("id", t.id);
    if (dbErr) return customToast.error("Could not update the template.");
    setTemplates((ts) => ts.map((x) => (x.id === t.id ? { ...x, enabled: !t.enabled } : x)));
  };

  const walletName = (id: string | null) => wallets.find((w) => w.id === id)?.name ?? "no wallet";
  const categoryOptions = categories
    .filter((c) => c.type === form.type.toUpperCase())
    .map((c) => ({ value: c.id, label: c.name }));

  return (
    <section className="bg-card border border-border rounded-3xl p-6 shadow-sm space-y-4" data-testid="templates-section">
      <h3 className="text-sm font-bold font-heading border-b border-border pb-3 flex items-center gap-2">
        <FileCode className="h-4 w-4 text-emerald-500" /> Parsing templates
      </h3>

      <form onSubmit={save} className="grid grid-cols-1 gap-3">
        <div className="space-y-1">
          <span className={label}>Start from a preset</span>
          <Select
            value=""
            placeholder="Choose a preset…"
            testId="preset-select"
            onValueChange={(v) => {
              const p = SYNC_PRESETS[Number(v)];
              if (p) set({ app: p.app, template: p.template, type: p.type, priority: p.priority });
            }}
            options={SYNC_PRESETS.map((p, i) => ({ value: String(i), label: p.label }))}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1">
            <span className={label}>App name contains</span>
            <input className={input} value={form.app} onChange={(e) => set({ app: e.target.value })} placeholder="VCB" data-testid="tpl-app" />
          </label>
          <div className="space-y-1">
            <span className={label}>Type</span>
            <Select
              value={form.type}
              testId="tpl-type"
              onValueChange={(v) => set({ type: v as TemplateType, category_id: "" })}
              options={[
                { value: "expense", label: "Expense" },
                { value: "income", label: "Income" },
                { value: "ignore", label: "Ignore (OTP, ads, own transfers)" },
              ]}
            />
          </div>
        </div>
        <label className="space-y-1">
          <span className={label}>Template</span>
          <textarea
            className={`${input} min-h-20 font-mono`}
            value={form.template}
            onChange={(e) => set({ template: e.target.value })}
            data-testid="tpl-template"
            placeholder="{any}Số dư TK VCB {any} -{amount} VND lúc {any}. Số dư {balance} VND. Ref {ref} {merchant}"
          />
          <span className="text-[10px] text-muted-foreground">
            Placeholders: {"{amount}"} (required) {"{merchant}"} {"{balance}"} {"{ref}"} {"{any}"}
          </span>
          {error && <span className="text-[10px] text-rose-500 block">{error}</span>}
        </label>
        {needsWallet && (
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <span className={label}>Wallet</span>
              <Select
                value={form.wallet_id}
                testId="tpl-wallet"
                placeholder="Pick a wallet"
                onValueChange={(v) => set({ wallet_id: v })}
                options={wallets.map((w) => ({ value: w.id, label: w.name }))}
              />
            </div>
            <div className="space-y-1">
              <span className={label}>Category (optional)</span>
              <Select
                value={form.category_id}
                placeholder="Uncategorized"
                onValueChange={(v) => set({ category_id: v })}
                options={[{ value: "", label: "Uncategorized" }, ...categoryOptions]}
              />
            </div>
          </div>
        )}
        <label className="space-y-1">
          <span className={label}>Test on a notification</span>
          <textarea
            className={`${input} min-h-16`}
            value={sample}
            onChange={(e) => setSample(e.target.value)}
            placeholder="Paste a notification text to preview"
          />
          {sample && !error && (
            <span className="text-[10px] block" data-testid="tpl-preview">
              {!preview
                ? "Does not match this text."
                : "ignored" in preview
                ? "Matches: will be ignored."
                : `Matches: ${preview.type} ${preview.amount.toLocaleString("en-US")} ₫ · ${preview.merchant}` +
                  (preview.balance !== undefined ? ` · bank balance ${preview.balance.toLocaleString("en-US")}` : "") +
                  (preview.ref ? ` · ref ${preview.ref}` : "")}
            </span>
          )}
        </label>
        <div className="flex gap-2">
          {editingId && (
            <button type="button" onClick={() => { setForm(EMPTY); setEditingId(null); }} className="flex-1 py-2.5 rounded-xl border border-border text-xs font-bold cursor-pointer">
              Cancel
            </button>
          )}
          <button type="submit" disabled={saving} className="flex-1 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer">
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {editingId ? "Update template" : "Save template"}
          </button>
        </div>
      </form>

      <ul className="space-y-2 border-t border-border pt-3" data-testid="tpl-list">
        {templates.length === 0 && <li className="text-xs text-muted-foreground">No templates yet. Start from a preset above.</li>}
        {templates.map((t) => (
          <li key={t.id} className={`border border-border rounded-2xl p-3 space-y-1 ${t.enabled ? "" : "opacity-50"}`}>
            <div className="flex items-center gap-2 text-[10px]">
              <span className="font-bold">{t.app}</span>
              <span className="text-muted-foreground">{t.type}{t.type !== "ignore" && ` → ${walletName(t.wallet_id)}`}</span>
              <label className="ml-auto flex items-center gap-1 text-muted-foreground cursor-pointer">
                <input type="checkbox" checked={t.enabled} onChange={() => toggle(t)} /> on
              </label>
              <button type="button" aria-label="Edit template" className="p-1 rounded-lg hover:bg-accent/40 cursor-pointer"
                onClick={() => { setEditingId(t.id); setForm({ ...EMPTY, ...t, wallet_id: t.wallet_id ?? "", category_id: t.category_id ?? "" }); }}>
                <Edit2 className="h-3.5 w-3.5" />
              </button>
              <button type="button" aria-label="Delete template" className="p-1 rounded-lg hover:bg-rose-500/10 hover:text-rose-500 cursor-pointer" onClick={() => remove(t.id)}>
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <code className="block text-[10px] text-muted-foreground break-all">{t.template}</code>
          </li>
        ))}
      </ul>
    </section>
  );
}
