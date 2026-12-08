"use client";

import React, { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  Bell,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Clock,
  PlusCircle,
  X,
  FileCode,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import {
  getUnparsedNotifications,
  saveTemplateAndReparse,
  type RawNotificationItem,
} from "@/app/actions/templates";
import { applyTemplate, validateTemplate } from "@/lib/templates";
import { useAuth } from "@/components/shared/AuthProvider";

export default function UnparsedPage() {
  const { user } = useAuth();
  const [items, setItems] = useState<RawNotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Template creation modal state
  const [activeItem, setActiveItem] = useState<RawNotificationItem | null>(null);
  const [appInput, setAppInput] = useState("");
  const [templateInput, setTemplateInput] = useState("");
  const [typeInput, setTypeInput] = useState<"expense" | "income" | "ignore">("expense");
  const [priorityInput, setPriorityInput] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);

  const fetchList = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await getUnparsedNotifications();
      if (res.success) {
        setItems(res.data);
      } else {
        setErrorMsg(res.error || "Failed to load unparsed notifications");
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Error loading data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // shortcut: tải dữ liệu khi mở màn; màn này được viết lại ở S1 (Bank sync)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchList();
  }, []);

  const openCreateModal = (item: RawNotificationItem) => {
    setActiveItem(item);
    setAppInput(item.app);
    setTemplateInput(item.text);
    setTypeInput("expense");
    setPriorityInput(0);
    setErrorMsg(null);
    setSuccessMsg(null);
  };

  const closeModal = () => {
    setActiveItem(null);
    setIsSaving(false);
  };

  // Live preview calculation as user edits template
  const { validationError, previewResult } = useMemo(() => {
    if (!activeItem || !templateInput) {
      return { validationError: "Template cannot be empty", previewResult: null };
    }

    const valErr = validateTemplate(templateInput, typeInput);
    if (valErr) {
      return { validationError: valErr, previewResult: null };
    }

    const result = applyTemplate(
      templateInput,
      typeInput,
      appInput || activeItem.app,
      activeItem.text
    );

    return { validationError: null, previewResult: result };
  }, [templateInput, typeInput, appInput, activeItem]);

  const canSave = !validationError && previewResult !== null && !isSaving;

  const handleSave = async () => {
    if (!canSave || !activeItem) return;

    setIsSaving(true);
    setErrorMsg(null);
    try {
      const res = await saveTemplateAndReparse({
        app: appInput,
        template: templateInput,
        type: typeInput,
        priority: priorityInput,
        userId: user?.id,
      });

      if (res.success) {
        setSuccessMsg(
          `Template saved! Successfully parsed & synced ${res.fixedCount} transaction(s).`
        );
        closeModal();
        await fetchList();
      } else {
        setErrorMsg(res.error || "Failed to save template");
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Error saving template");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex-1 space-y-6 max-w-4xl mx-auto w-full py-4 text-foreground">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20">
              <Bell className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold font-heading tracking-tight">Unparsed Notifications</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Bank notifications waiting for matching parser templates.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/templates"
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-semibold transition-all active:scale-95"
          >
            <FileCode className="h-3.5 w-3.5" />
            <span>Manage Templates</span>
          </Link>
          <button
            onClick={fetchList}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-2 bg-card hover:bg-accent border border-border rounded-xl text-xs font-semibold transition-all active:scale-95 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Notifications banner */}
      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg(null)} className="p-1 hover:opacity-75">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-center justify-between gap-3 animate-fade-in">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="p-1 hover:opacity-75">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Loading state */}
      {loading ? (
        <div className="py-20 text-center text-xs text-muted-foreground">
          <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-emerald-500" />
          <span>Fetching notifications from database...</span>
        </div>
      ) : items.length === 0 ? (
        /* Empty state */
        <div className="py-20 text-center rounded-3xl bg-card border border-border p-8">
          <div className="inline-flex p-3 rounded-2xl bg-emerald-500/10 text-emerald-500 mb-3 border border-emerald-500/20">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <h4 className="text-sm font-bold font-heading">No Unparsed Notifications</h4>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
            All received bank notifications have been parsed and synced to your transactions.
          </p>
          <div className="mt-4">
            <Link
              href="/templates"
              className="text-xs text-emerald-500 hover:underline font-semibold"
            >
              View configured templates →
            </Link>
          </div>
        </div>
      ) : (
        /* Unparsed List */
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
              {items.length} Unparsed {items.length === 1 ? "Alert" : "Alerts"}
            </span>
          </div>

          {items.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-2xl bg-card border border-border hover:border-muted-foreground/30 transition-all space-y-3"
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-xs border border-emerald-500/20">
                    {item.app}
                  </span>
                  <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    {new Date(item.created_at).toLocaleString()}
                  </span>
                </div>
                <button
                  onClick={() => openCreateModal(item)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs rounded-xl shadow-sm transition-all active:scale-95 cursor-pointer"
                >
                  <PlusCircle className="h-3.5 w-3.5" />
                  <span>Create Template</span>
                </button>
              </div>

              <div className="p-3 rounded-xl bg-background border border-border text-xs font-mono text-foreground break-words select-all">
                {item.text}
              </div>

              {item.parse_error && (
                <div className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                  <span className="text-amber-500 font-semibold">Error:</span>
                  <span>{item.parse_error}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* CREATE TEMPLATE MODAL */}
      {activeItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
          <div className="bg-card border border-border rounded-3xl max-w-2xl w-full p-6 space-y-5 shadow-2xl relative my-8">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="font-heading font-bold text-base flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-emerald-500" />
                  Create Parser Template
                </h3>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Replace dynamic values with placeholders: <code className="bg-accent px-1 rounded font-mono text-emerald-500">&#123;amount&#125;</code>, <code className="bg-accent px-1 rounded font-mono text-emerald-500">&#123;merchant&#125;</code>, <code className="bg-accent px-1 rounded font-mono text-emerald-500">&#123;any&#125;</code>
                </p>
              </div>
              <button
                onClick={closeModal}
                className="p-1 rounded-lg hover:bg-accent text-muted-foreground hover:text-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Target Raw Text Reference */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                Target Notification Text:
              </label>
              <div className="p-2.5 rounded-xl bg-background border border-border text-xs font-mono text-muted-foreground break-words">
                {activeItem.text}
              </div>
            </div>

            {/* Form Fields */}
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                    Bank / App Name
                  </label>
                  <input
                    type="text"
                    value={appInput}
                    onChange={(e) => setAppInput(e.target.value)}
                    placeholder="e.g. Vietcombank"
                    className="w-full bg-background border border-border rounded-xl p-2.5 text-xs text-foreground focus:outline-none focus:border-emerald-500/40"
                  />
                  <span className="text-[9px] text-muted-foreground mt-0.5 block">
                    Matches if notification app contains this name
                  </span>
                </div>

                <div>
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                    Transaction Type
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setTypeInput("expense")}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                        typeInput === "expense"
                          ? "bg-rose-500/10 border-rose-500/40 text-rose-500"
                          : "bg-background border-border text-muted-foreground"
                      }`}
                    >
                      Expense (-)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTypeInput("income")}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                        typeInput === "income"
                          ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-500"
                          : "bg-background border-border text-muted-foreground"
                      }`}
                    >
                      Income (+)
                    </button>
                    <button
                      type="button"
                      onClick={() => setTypeInput("ignore")}
                      className={`flex-1 py-2 text-xs font-bold rounded-xl border transition-all cursor-pointer ${
                        typeInput === "ignore"
                          ? "bg-slate-500/20 border-slate-500/50 text-slate-200"
                          : "bg-background border-border text-muted-foreground"
                      }`}
                    >
                      Ignore (skip)
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                    Template Pattern
                  </label>
                  <div className="flex gap-1 text-[9px]">
                    <button
                      type="button"
                      onClick={() => setTemplateInput((prev) => prev + " {amount}")}
                      className="px-1.5 py-0.5 rounded bg-accent hover:bg-muted text-foreground font-mono"
                    >
                      +&#123;amount&#125;
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplateInput((prev) => prev + " {merchant}")}
                      className="px-1.5 py-0.5 rounded bg-accent hover:bg-muted text-foreground font-mono"
                    >
                      +&#123;merchant&#125;
                    </button>
                    <button
                      type="button"
                      onClick={() => setTemplateInput((prev) => prev + " {any}")}
                      className="px-1.5 py-0.5 rounded bg-accent hover:bg-muted text-foreground font-mono"
                    >
                      +&#123;any&#125;
                    </button>
                  </div>
                </div>
                <textarea
                  value={templateInput}
                  onChange={(e) => setTemplateInput(e.target.value)}
                  rows={3}
                  className="w-full bg-background border border-border rounded-xl p-3 text-xs font-mono text-foreground focus:outline-none focus:border-emerald-500/40 leading-relaxed"
                  placeholder={
                    typeInput === "ignore"
                      ? "e.g. Your OTP is {any}. Do not share it."
                      : "e.g. Your account -{amount} VND at {merchant}"
                  }
                />
                <p className="text-[10px] text-muted-foreground/90 mt-1.5 bg-accent/40 p-2 rounded-xl border border-border/60 leading-normal">
                  💡 <strong>Tip:</strong> Notification has extra text at the start or end? Add <code className="font-mono text-emerald-500">&#123;any&#125;</code> there. Example: <code className="font-mono text-emerald-500">&#123;any&#125; Your account -&#123;amount&#125; VND at &#123;merchant&#125; &#123;any&#125;</code>
                </p>
              </div>

              <div>
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                  Priority (Optional)
                </label>
                <input
                  type="number"
                  value={priorityInput}
                  onChange={(e) => setPriorityInput(parseInt(e.target.value, 10) || 0)}
                  className="w-32 bg-background border border-border rounded-xl p-2.5 text-xs text-foreground focus:outline-none focus:border-emerald-500/40"
                />
                <span className="text-[9px] text-muted-foreground mt-0.5 block">
                  Higher numbers are evaluated first (default: 0)
                </span>
              </div>
            </div>

            {/* LIVE PREVIEW BOX */}
            <div className="space-y-1.5">
              <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                Live Preview:
              </label>

              {validationError ? (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{validationError}</span>
                </div>
              ) : previewResult ? (
                "ignored" in previewResult && previewResult.ignored ? (
                  <div className="p-3.5 rounded-xl bg-slate-500/10 border border-slate-500/30 space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-200 font-bold text-xs">
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      <span>Will be ignored (no expense created)</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      This alert matches your ignore rule. It will be marked as parsed with parse_error = &apos;ignored&apos; and removed from unparsed alerts.
                    </p>
                  </div>
                ) : "amount" in previewResult ? (
                  <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-2">
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-bold text-xs">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Template Matches! Preview Output:</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-xs pt-1 border-t border-emerald-500/20">
                      <div>
                        <span className="text-[9px] text-muted-foreground uppercase block">Amount</span>
                        <span className="font-bold font-mono text-foreground">
                          {previewResult.amount.toLocaleString()} VND
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground uppercase block">Merchant</span>
                        <span className="font-semibold text-foreground truncate block">
                          {previewResult.merchant}
                        </span>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground uppercase block">Type</span>
                        <span
                          className={`font-bold uppercase text-[11px] ${
                            previewResult.type === "expense" ? "text-rose-500" : "text-emerald-500"
                          }`}
                        >
                          {previewResult.type}
                        </span>
                      </div>
                    </div>
                  </div>
                ) : null
              ) : (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Pattern does not match this text yet. Adjust placeholders.</span>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 text-xs rounded-xl border border-border hover:bg-accent transition-all cursor-pointer font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={!canSave}
                className="flex items-center gap-2 px-5 py-2 text-xs rounded-xl font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all active:scale-95 disabled:opacity-40 disabled:pointer-events-none cursor-pointer shadow-md shadow-emerald-500/10"
              >
                {isSaving ? (
                  <>
                    <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    <span>Saving & Parsing...</span>
                  </>
                ) : (
                  <>
                    <span>Save & Sync Retroactively</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
