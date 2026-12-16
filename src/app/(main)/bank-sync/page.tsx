"use client";

// Màn Bank Sync (spec: docs/product/features/bank-notification-sync.md).
// Khóa đồng bộ, thông báo đã nhận, mẫu bóc tách. Đọc/ghi qua Supabase (anon key + RLS);
// riêng "xử lý lại" gọi /api/bank-sync/reprocess (server xác thực rồi mới dùng service role).
import React, { useCallback, useEffect, useState } from "react";
import { Copy, EyeOff, FileCode, KeyRound, Loader2, Play, RefreshCw, Trash2, Smartphone } from "lucide-react";
import { authHeaders, supabase } from "@/lib/supabase";
import TemplatesSection, { type TemplateDraft } from "./templates-section";
import { useAuth } from "@/components/shared/AuthProvider";
import { customToast } from "@/components/ui/custom-toast";

interface RawNotification {
  id: string;
  app: string;
  text: string;
  received_at: string;
  status: "pending" | "unparsed" | "ignored" | "duplicate" | "created" | "matched";
  reason: string | null;
}

const STATUS_LABEL: Record<RawNotification["status"], { label: string; cls: string }> = {
  pending: { label: "Received", cls: "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20" },
  unparsed: { label: "Unparsed", cls: "bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20" },
  ignored: { label: "Ignored", cls: "bg-slate-500/10 text-slate-500 border-slate-500/20" },
  duplicate: { label: "Duplicate", cls: "bg-slate-500/10 text-slate-500 border-slate-500/20" },
  created: { label: "Synced", cls: "bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20" },
  matched: { label: "Matched", cls: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20" },
};

const DELETABLE = new Set(["pending", "unparsed", "ignored", "duplicate"]); // dòng đã ghi tiền là dấu chống trùng (BUG-033)
const WAITING = new Set(["pending", "unparsed"]);

const ENDPOINT = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/notify`;

export default function BankSyncPage() {
  const { user } = useAuth();
  const [keyCreatedAt, setKeyCreatedAt] = useState<string | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null); // chỉ hiện một lần sau khi tạo
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [items, setItems] = useState<RawNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<(TemplateDraft & { key: number }) | null>(null);
  const [processing, setProcessing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [keyRes, listRes] = await Promise.all([
      supabase.from("sync_keys").select("created_at").maybeSingle(),
      supabase
        .from("raw_notifications")
        .select("id, app, text, received_at, status, reason")
        .order("received_at", { ascending: false })
        .limit(100),
    ]);
    if (keyRes.error || listRes.error) customToast.error("Failed to load bank sync data.");
    setKeyCreatedAt(keyRes.data?.created_at ?? null);
    setItems((listRes.data as RawNotification[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- tải dữ liệu lần đầu khi đã đăng nhập
    if (user) load();
  }, [user, load]);

  const rotateKey = async () => {
    if (keyCreatedAt && !confirmRotate) {
      setConfirmRotate(true);
      return;
    }
    setRotating(true);
    const { data, error } = await supabase.rpc("rotate_sync_key");
    setRotating(false);
    setConfirmRotate(false);
    if (error || typeof data !== "string") {
      customToast.error("Could not create a sync key. Please try again.");
      return;
    }
    setNewKey(data);
    setKeyCreatedAt(new Date().toISOString());
  };

  const copy = async (text: string, what: string) => {
    try {
      await navigator.clipboard.writeText(text);
      customToast.success(`${what} copied.`);
    } catch {
      customToast.error("Copy failed. Select the text and copy it manually.");
    }
  };

  const process = async () => {
    setProcessing(true);
    try {
      // BUG-040: server xử lý theo từng đợt có giới hạn thời gian, gọi tiếp cho tới khi hết.
      const counts: Record<string, number> = {};
      let after: string | null = null;
      let finished = false;
      for (let round = 0; round < 50; round++) {
        const qs: string = after ? `?after=${encodeURIComponent(after)}` : "";
        const res = await fetch(`/api/bank-sync/reprocess${qs}`, { method: "POST", headers: await authHeaders() });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { counts: Record<string, number>; next: string | null };
        for (const [k, v] of Object.entries(body.counts)) counts[k] = (counts[k] ?? 0) + v;
        if (!body.next) { finished = true; break; }
        after = body.next;
      }
      const done = Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(", ");
      if (!finished) customToast.error("Not finished yet. Tap Process waiting again to continue.");
      customToast.success(done ? `Processed: ${done}.` : "Nothing waiting.");
    } catch {
      customToast.error("Processing failed. Notifications are kept; try again.");
    }
    setProcessing(false);
    load();
  };

  const ignore = async (id: string) => {
    const { error } = await supabase.rpc("ignore_notification", { p_id: id });
    if (error) return customToast.error("Could not ignore this notification.");
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, status: "ignored", reason: "ignored by user" } : n)));
  };

  const remove = async (id: string) => {
    const { data, error } = await supabase.from("raw_notifications").delete().eq("id", id).select("id");
    if (error || !data?.length) {
      customToast.error("Could not delete this notification.");
      return;
    }
    setItems((prev) => prev.filter((n) => n.id !== id));
  };

  return (
    <div className="flex-1 space-y-6 relative text-foreground font-sans">
      <div className="rounded-3xl bg-card border border-border p-6 relative overflow-hidden shadow-sm">
        <p className="text-xs font-bold text-muted-foreground tracking-wide uppercase">Automation</p>
        <h1 className="text-2xl font-extrabold tracking-tight font-heading mt-2">Bank Sync</h1>
        <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">
          Your phone forwards bank notifications here. Each one is stored exactly as received.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
        {/* Khóa đồng bộ */}
        <div className="md:col-span-2 space-y-4">
          <section className="bg-card border border-border rounded-3xl p-6 shadow-sm space-y-4">
            <h3 className="text-sm font-bold font-heading border-b border-border pb-3 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-emerald-500" /> Sync key
            </h3>
            <p className="text-xs text-muted-foreground" data-testid="sync-key-status">
              {keyCreatedAt
                ? `Active key created ${new Date(keyCreatedAt).toLocaleString("en-GB")}.`
                : "No sync key yet. Create one, then paste it into MacroDroid on your phone."}
            </p>

            {newKey && (
              <div className="space-y-2 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-3">
                <p className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                  Copy this key now. It will not be shown again.
                </p>
                <code data-testid="sync-key-value" className="block text-[11px] break-all bg-background border border-border rounded-xl p-2">
                  {newKey}
                </code>
                <button
                  type="button"
                  onClick={() => copy(newKey, "Key")}
                  className="w-full py-2 rounded-xl border border-border text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-accent/40 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy key
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={rotateKey}
              disabled={rotating}
              className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                confirmRotate ? "bg-rose-500 text-white hover:bg-rose-600" : "bg-emerald-500 text-white hover:bg-emerald-600"
              }`}
            >
              {rotating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {!keyCreatedAt ? "Create sync key" : confirmRotate ? "Click again: the old key stops working" : "Create new key"}
            </button>

            <div className="space-y-1.5 border-t border-border pt-3">
              <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Phone setup</span>
              <ol className="text-[11px] text-muted-foreground list-decimal pl-4 space-y-1">
                <li>MacroDroid trigger: Notification Received from your bank apps.</li>
                <li>Action: HTTP Request, method POST, URL below + <code>{"?app={not_app_name}"}</code>.</li>
                <li>Header <code>x-sync-key</code> = your key.</li>
                <li>
                  Content type <code>text/plain</code>, body: notification title and text (<code>{"{not_title} {notification}"}</code>).
                </li>
              </ol>
              <div className="flex gap-2">
                <code className="flex-1 text-[10px] break-all bg-background border border-border rounded-xl p-2">{ENDPOINT}</code>
                <button
                  type="button"
                  aria-label="Copy URL"
                  onClick={() => copy(ENDPOINT, "URL")}
                  className="px-3 rounded-xl border border-border hover:bg-accent/40 cursor-pointer"
                >
                  <Copy className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </section>
          <TemplatesSection key={draft?.key ?? 0} draft={draft} onSaved={process} />
        </div>

        {/* Thông báo đã nhận */}
        <section className="md:col-span-3 bg-card border border-border rounded-3xl p-6 shadow-sm">
          <h3 className="text-sm font-bold font-heading border-b border-border pb-3 mb-4 flex items-center gap-2">
            <Smartphone className="h-4 w-4 text-emerald-500" /> Received notifications
            <button
              type="button"
              onClick={process}
              disabled={processing}
              className="ml-auto px-2 py-1 rounded-lg border border-border text-[10px] font-bold flex items-center gap-1 hover:bg-accent/40 cursor-pointer"
            >
              {processing ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />} Process waiting
            </button>
            <button
              type="button"
              onClick={load}
              aria-label="Refresh"
              className="p-1.5 rounded-lg hover:bg-accent/40 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </h3>

          {loading && items.length === 0 ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
            </div>
          ) : items.length === 0 ? (
            <p className="text-xs text-muted-foreground py-8 text-center">
              Nothing received yet. Once your phone is set up, new bank notifications appear here.
            </p>
          ) : (
            <ul className="space-y-3" data-testid="raw-list">
              {items.map((n) => {
                const s = STATUS_LABEL[n.status];
                return (
                  <li key={n.id} className="border border-border rounded-2xl p-3 space-y-1.5">
                    <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                      <span className="font-bold text-foreground">{n.app}</span>
                      <span>{new Date(n.received_at).toLocaleString("en-GB")}</span>
                      <span className={`ml-auto font-semibold border px-1.5 py-0.5 rounded-full ${s.cls}`}>{s.label}</span>
                      {WAITING.has(n.status) && !n.reason?.startsWith("invalid_") && (
                        <>
                          <button
                            type="button"
                            aria-label="Make template"
                            onClick={() => setDraft({ app: n.app, template: n.text, key: Date.now() })}
                            className="p-1 rounded-lg hover:bg-accent/40 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <FileCode className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Ignore notification"
                            onClick={() => ignore(n.id)}
                            className="p-1 rounded-lg hover:bg-accent/40 text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <EyeOff className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                      {DELETABLE.has(n.status) && (
                        <button
                          type="button"
                          aria-label="Delete notification"
                          onClick={() => remove(n.id)}
                          className="p-1 rounded-lg hover:bg-rose-500/10 text-muted-foreground hover:text-rose-500 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-xs break-words">{n.text}</p>
                    {n.reason && <p className="text-[10px] text-amber-600 dark:text-amber-400">{n.reason}</p>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
