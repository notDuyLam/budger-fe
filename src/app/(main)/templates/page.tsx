"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  FileCode,
  Plus,
  Trash2,
  Edit2,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  X,
  Power,
  ArrowLeft,
  ArrowUpDown,
} from "lucide-react";
import {
  getTemplates,
  toggleTemplateEnabled,
  updateTemplate,
  deleteTemplate,
  saveTemplateAndReparse,
  type ParserTemplate,
} from "@/app/actions/templates";
import { validateTemplate } from "@/lib/templates";

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<ParserTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Edit / Add modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<ParserTemplate | null>(null);
  const [appInput, setAppInput] = useState("");
  const [templateInput, setTemplateInput] = useState("");
  const [typeInput, setTypeInput] = useState<"expense" | "income" | "ignore">("expense");
  const [priorityInput, setPriorityInput] = useState<number>(0);
  const [isSaving, setIsSaving] = useState(false);

  const fetchList = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await getTemplates();
      if (res.success) {
        setTemplates(res.data);
      } else {
        setErrorMsg(res.error || "Failed to load templates");
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Error fetching templates");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // shortcut: tải dữ liệu khi mở màn; màn này được viết lại ở S1 (Bank sync)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    fetchList();
  }, []);

  const openAddModal = () => {
    setEditingTemplate(null);
    setAppInput("");
    setTemplateInput("");
    setTypeInput("expense");
    setPriorityInput(0);
    setIsModalOpen(true);
  };

  const openEditModal = (t: ParserTemplate) => {
    setEditingTemplate(t);
    setAppInput(t.app);
    setTemplateInput(t.template);
    setTypeInput(t.type);
    setPriorityInput(t.priority);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingTemplate(null);
  };

  const handleToggle = async (t: ParserTemplate) => {
    try {
      const res = await toggleTemplateEnabled(t.id, !t.enabled);
      if (res.success) {
        setTemplates((prev) =>
          prev.map((item) => (item.id === t.id ? { ...item, enabled: !t.enabled } : item))
        );
      } else {
        setErrorMsg(res.error || "Failed to toggle template");
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Error toggling template");
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to delete this template?")) return;
    try {
      const res = await deleteTemplate(id);
      if (res.success) {
        setTemplates((prev) => prev.filter((t) => t.id !== id));
        setSuccessMsg("Template deleted successfully.");
      } else {
        setErrorMsg(res.error || "Failed to delete template");
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Error deleting template");
    }
  };

  const handleSaveModal = async () => {
    const valErr = validateTemplate(templateInput, typeInput);
    if (valErr) {
      setErrorMsg(valErr);
      return;
    }

    setIsSaving(true);
    setErrorMsg(null);
    try {
      if (editingTemplate) {
        // Update existing
        const res = await updateTemplate(editingTemplate.id, {
          app: appInput,
          template: templateInput,
          type: typeInput,
          priority: priorityInput,
        });

        if (res.success) {
          setSuccessMsg("Template updated successfully.");
          closeModal();
          await fetchList();
        } else {
          setErrorMsg(res.error || "Failed to update template");
        }
      } else {
        // Add new
        const res = await saveTemplateAndReparse({
          app: appInput,
          template: templateInput,
          type: typeInput,
          priority: priorityInput,
        });

        if (res.success) {
          setSuccessMsg(
            `Template created! Retroactively parsed ${res.fixedCount} matching notification(s).`
          );
          closeModal();
          await fetchList();
        } else {
          setErrorMsg(res.error || "Failed to create template");
        }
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
            <Link
              href="/unparsed"
              className="p-2 rounded-xl bg-card hover:bg-accent border border-border text-muted-foreground hover:text-foreground transition-all"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h2 className="text-xl font-bold font-heading tracking-tight">Parser Templates</h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Custom bank rules to parse incoming notifications automatically.
              </p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={openAddModal}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 rounded-xl text-xs font-bold shadow-md shadow-emerald-500/10 transition-all active:scale-95 cursor-pointer"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Add Template</span>
          </button>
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

      {/* Template list */}
      {loading ? (
        <div className="py-20 text-center text-xs text-muted-foreground">
          <RefreshCw className="h-6 w-6 animate-spin mx-auto mb-2 text-emerald-500" />
          <span>Loading templates...</span>
        </div>
      ) : templates.length === 0 ? (
        <div className="py-20 text-center rounded-3xl bg-card border border-border p-8">
          <div className="inline-flex p-3 rounded-2xl bg-accent text-muted-foreground mb-3 border border-border">
            <FileCode className="h-6 w-6" />
          </div>
          <h4 className="text-sm font-bold font-heading">No Templates Configured</h4>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm mx-auto">
            You have not created any custom parser templates yet. Create one manually or build one from unparsed notifications.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <button
              onClick={openAddModal}
              className="px-4 py-2 bg-emerald-500 text-slate-950 font-bold text-xs rounded-xl"
            >
              Add First Template
            </button>
            <Link
              href="/unparsed"
              className="px-4 py-2 bg-card border border-border text-foreground font-semibold text-xs rounded-xl hover:bg-accent"
            >
              View Unparsed Notifications
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
              {templates.length} {templates.length === 1 ? "Template" : "Templates"} Active
            </span>
          </div>

          {templates.map((t) => (
            <div
              key={t.id}
              className={`p-4 rounded-2xl bg-card border transition-all space-y-3 ${
                t.enabled
                  ? "border-border hover:border-muted-foreground/30"
                  : "border-border/50 opacity-60 bg-card/60"
              }`}
            >
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold text-xs border border-emerald-500/20">
                    {t.app}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase border ${
                      t.type === "expense"
                        ? "bg-rose-500/10 text-rose-500 border-rose-500/20"
                        : t.type === "income"
                        ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
                        : "bg-slate-500/10 text-slate-400 border-slate-500/20"
                    }`}
                  >
                    {t.type}
                  </span>
                  <span className="text-[10px] text-muted-foreground flex items-center gap-0.5 font-mono">
                    <ArrowUpDown className="h-3 w-3" /> Priority: {t.priority}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => handleToggle(t)}
                    title={t.enabled ? "Disable Template" : "Enable Template"}
                    className={`p-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer ${
                      t.enabled
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500 hover:bg-emerald-500/20"
                        : "bg-accent border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => openEditModal(t)}
                    className="p-2 rounded-xl bg-card hover:bg-accent border border-border text-muted-foreground hover:text-foreground transition-all cursor-pointer"
                  >
                    <Edit2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(t.id)}
                    className="p-2 rounded-xl bg-card hover:bg-rose-500/10 border border-border hover:border-rose-500/30 text-muted-foreground hover:text-rose-500 transition-all cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-background border border-border text-xs font-mono text-foreground break-words select-all">
                {t.template}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ADD / EDIT MODAL */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto animate-fade-in">
          <div className="bg-card border border-border rounded-3xl max-w-xl w-full p-6 space-y-5 shadow-2xl relative my-8">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="font-heading font-bold text-base">
                {editingTemplate ? "Edit Parser Template" : "Add Parser Template"}
              </h3>
              <button onClick={closeModal} className="p-1 hover:bg-accent rounded-lg text-muted-foreground">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                    App Name
                  </label>
                  <input
                    type="text"
                    value={appInput}
                    onChange={(e) => setAppInput(e.target.value)}
                    placeholder="e.g. Vietcombank"
                    className="w-full bg-background border border-border rounded-xl p-2.5 text-xs text-foreground focus:outline-none focus:border-emerald-500/40"
                  />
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
                <label className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">
                  Template Pattern
                </label>
                <textarea
                  value={templateInput}
                  onChange={(e) => setTemplateInput(e.target.value)}
                  rows={3}
                  className="w-full bg-background border border-border rounded-xl p-3 text-xs font-mono text-foreground focus:outline-none focus:border-emerald-500/40"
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
                  Priority
                </label>
                <input
                  type="number"
                  value={priorityInput}
                  onChange={(e) => setPriorityInput(parseInt(e.target.value, 10) || 0)}
                  className="w-32 bg-background border border-border rounded-xl p-2.5 text-xs text-foreground focus:outline-none focus:border-emerald-500/40"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={closeModal}
                className="px-4 py-2 text-xs rounded-xl border border-border hover:bg-accent font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveModal}
                disabled={isSaving || !appInput.trim() || !templateInput.trim()}
                className="px-5 py-2 text-xs rounded-xl font-bold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-all disabled:opacity-40 cursor-pointer shadow-md shadow-emerald-500/10"
              >
                {isSaving ? "Saving..." : "Save Template"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
