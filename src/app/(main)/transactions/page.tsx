"use client";

import React, { useState, useRef, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { 
  Search, 
  Sparkles, 
  History, 
  Send, 
  Check, 
  X, 
  SlidersHorizontal,
  Coffee,
  DollarSign,
  TrendingUp,
  ShoppingBag,
  UserCheck,
  Plus,
  Loader2,
  Trash2,
  Edit2,
  Calendar,
  Wallet as WalletIcon,
  Tag,
  Users,
  EyeOff,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Sparkle,
  Home,
  Car,
  Activity,
  BookOpen,
  Gamepad2,
  Gift,
  HelpCircle,
  CreditCard,
  ArrowLeftRight,
  AlertTriangle,
  Bell
} from "lucide-react";
import { authHeaders, supabase } from "@/lib/supabase";
import { useAuth } from "@/components/shared/AuthProvider";
import Portal from "@/components/shared/Portal";
import { Select } from "@/components/ui/select";
import { MoneyInput } from "@/components/ui/money-input";
import { z } from "zod";
import { customToast } from "@/components/ui/custom-toast";
import { aiErrorMessage } from "@/lib/ai/error-message";
import { findSyncedTwin, markSyncReviewed, type SyncedTwin } from "@/lib/bank-sync";
import {
  saveTransactions,
  updateTransactionDetails,
  deleteTransaction,
  planRepayment,
  describeMoneyError,
  MoneyError,
  txWalletEffect,
  openDebts,
  pickOldestOpenDebt,
  paidOnBehalfRows,
  parseVndInput,
  needsLargeConfirm,
  type SaveRow,
  type RepaymentDirection,
} from "@/lib/money";

interface Wallet {
  id: string;
  name: string;
  balance: number;
  is_hidden?: boolean;
  is_credit_card?: boolean;
  is_balance_masked?: boolean;
}

interface Category {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
  icon?: string | null;
}

interface Transaction {
  id: string;
  description: string;
  amount: number;
  type: string;
  created_at: string;
  wallet_id: string;
  to_wallet_id?: string | null;
  debt_partner_id?: string | null;
  category_id?: string | null;
  note?: string;
  wallet_name?: string;
  to_wallet_name?: string;
  category_name?: string;
  debt_partner_name?: string;
  status?: string;
  due_date?: string | null;
  repaid_by_transaction_id?: string | null;
  repays_transaction_id?: string | null;
  direction?: number | null;
  dateStr?: string;
  wallet_balance_after?: number | null;
  to_wallet_balance_after?: number | null;
  source?: string;
  bank_matched_at?: string | null;
}

interface Message {
  id: string;
  dbId?: string; // supabase ID
  sender: "user" | "ai";
  text: string;
  time: string;
  confirmationCard?: {
    type: string;
    amount: number;
    wallet: string;
    to_wallet?: string | null;
    category?: string | null;
    description: string;
    note?: string;
    partner?: string;
    due_date?: string | null;
    /** Trả nợ: đối tác trả mình (THEY_PAY_ME) hay mình trả đối tác (I_PAY_THEM). */
    repayment_direction?: RepaymentDirection | null;
    /** Q21: người khác trả hộ → lưu thêm dòng đi vay. */
    paid_on_behalf?: boolean;
    /** Trả nợ: cách chia đã xem trước khi tạo thẻ (DB vẫn tự chia lại khi lưu). */
    repayment_plan?: { debt_id: string; amount: number; label: string }[];
    repayment_error?: string | null;
    /** BUG-001: ví do app đoán (câu chat không nói ví) → thẻ cho đổi ví. */
    wallet_guessed?: boolean;
    status: "pending" | "saved" | "cancelled";
  };
}

const transactionSchema = z.object({
  description: z.string().min(1, "Description is required").max(100, "Description must be under 100 characters"),
  amount: z.string().min(1, "Amount is required").refine(val => {
    const num = parseFloat(val.replace(/\./g, ''));
    return !isNaN(num) && num > 0;
  }, "Amount must be greater than 0"),
  type: z.string(),
  walletId: z.string().min(1, "Source Wallet is required"),
  toWalletId: z.string().optional(),
  categoryId: z.string().optional(),
  partnerId: z.string().optional(),
  newPartnerName: z.string().optional(),
  dueDate: z.string().optional(),
  note: z.string().optional(),
  repayDebtId: z.string().optional()
}).superRefine((data, ctx) => {
  const isTransfer = data.type === "TRANSFER";
  const isDebt = data.type === "DEBT_LENT" || data.type === "DEBT_BORROWED";
  const isRepayment = data.type === "DEBT_REPAYMENT";

  if (isTransfer) {
    if (!data.toWalletId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["toWalletId"],
        message: "Destination Wallet is required"
      });
    } else if (data.toWalletId === data.walletId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["toWalletId"],
        message: "Source and destination wallets must be different"
      });
    }
  }

  if (!isDebt && !isRepayment && !isTransfer && !data.categoryId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["categoryId"],
      message: "Category is required"
    });
  }

  if ((isDebt || isRepayment) && !data.partnerId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["partnerId"],
      message: "Debt Partner is required"
    });
  }

  if (isRepayment && !data.repayDebtId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["repayDebtId"],
      message: "Choose which debt this repayment is for"
    });
  }

  if (isDebt && data.partnerId === "NEW" && (!data.newPartnerName || !data.newPartnerName.trim())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["newPartnerName"],
      message: "Partner name is required"
    });
  }
});

const getWeekDateRange = (weekStr: string) => {
  const [yearStr, weekNumStr] = weekStr.split("-W");
  const year = parseInt(yearStr);
  const week = parseInt(weekNumStr);
  
  const jan4 = new Date(year, 0, 4);
  const dayOfWeek = jan4.getDay();
  const dayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const firstMonday = new Date(jan4.setDate(jan4.getDate() + dayOffset));
  
  const targetMonday = new Date(firstMonday.setDate(firstMonday.getDate() + (week - 1) * 7));
  targetMonday.setHours(0,0,0,0);
  
  const targetSunday = new Date(targetMonday);
  targetSunday.setDate(targetSunday.getDate() + 6);
  targetSunday.setHours(23,59,59,999);
  
  return { start: targetMonday, end: targetSunday };
};

const getMonthDateRange = (monthStr: string) => {
  const [year, month] = monthStr.split("-").map(Number);
  const start = new Date(year, month - 1, 1, 0, 0, 0, 0);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  return { start, end };
};

const getYearDateRange = (yearVal: number) => {
  const start = new Date(yearVal, 0, 1, 0, 0, 0, 0);
  const end = new Date(yearVal, 11, 31, 23, 59, 59, 999);
  return { start, end };
};

/** Một lần ghi (lưu mới, hoặc cập nhật dòng ngân hàng Q39); trả id các dòng. */
type SaveWrite = () => Promise<string[]>;

export default function TransactionsPage() {
  return (
    <Suspense fallback={
      <div className="flex-1 flex items-center justify-center p-8 text-xs text-muted-foreground">
        <span className="animate-pulse">Loading Transaction Manager...</span>
      </div>
    }>
      <TransactionsContent />
    </Suspense>
  );
}

function TransactionsContent() {
  const { user } = useAuth();
  const searchParams = useSearchParams();
  
  const initialTab = searchParams.get("tab") === "ai" ? "ai" : "history";
  const [activeTab, setActiveTab] = useState<"history" | "ai">(initialTab);

  // Data States from DB
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [debtPartners, setDebtPartners] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);

  // --- FILTER STATES ---
  const [searchQuery, setSearchQuery] = useState("");
  const [filterWalletId, setFilterWalletId] = useState("All");
  const [filterCategoryId, setFilterCategoryId] = useState("All");
  const [filterType, setFilterType] = useState("All");
  const [filterPartnerId, setFilterPartnerId] = useState("All");
  const [filterStartDate, setFilterStartDate] = useState("");
  const [filterEndDate, setFilterEndDate] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // --- MANUAL TRANSACTION FORM STATES & HOOK-FORM ---
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Hỏi lại trước khi tạo đối tác mới từ tên do AI đoán. Đối tác được tạo CÙNG LÚC với giao dịch (save_transaction).
  const [partnerConfirmData, setPartnerConfirmData] = useState<{
    partnerName: string;
    onConfirm: () => Promise<void>;
    onCancel: () => void;
  } | null>(null);
  // Hỏi lại trước khi lưu giao dịch lớn (needsLargeConfirm), dùng chung cho form tay và thẻ AI.
  const [largeConfirm, setLargeConfirm] = useState<{
    type: string;
    amount: number;
    walletName: string;
    onConfirm: () => Promise<void>;
  } | null>(null);
  // Q39: ngân hàng đã ghi khoản sắp lưu
  const [twinConfirm, setTwinConfirm] = useState<{
    twin: SyncedTwin;
    walletName: string;
    late: boolean; // BUG-041: ngân hàng ghi cùng lúc, dòng của anh ĐÃ lưu
    onUpdate: () => Promise<void>;
    onNew: () => Promise<void>;
  } | null>(null);
  // Xem trước cách chia một lần trả (Q11), lấy từ hàm DB plan_repayment
  const [repayPreview, setRepayPreview] = useState<{ debt_id: string; amount: number }[] | null>(null);

  const { register, handleSubmit, setValue, watch, trigger, reset, setError, formState: { errors: formErrors } } = useForm({
    resolver: zodResolver(transactionSchema),
    defaultValues: {
      description: "",
      amount: "",
      type: "EXPENSE",
      walletId: "",
      toWalletId: "",
      categoryId: "",
      partnerId: "",
      newPartnerName: "",
      dueDate: "",
      note: "",
      repayDebtId: ""
    }
  });

  const formType = watch("type") || "EXPENSE";
  const formWalletId = watch("walletId") || "";
  const formToWalletId = watch("toWalletId") || "";
  const formCategoryId = watch("categoryId") || "";
  const formPartnerId = watch("partnerId") || "";
  const formNewPartnerName = watch("newPartnerName") || "";
  const formDueDate = watch("dueDate") || "";
  const formDescription = watch("description") || "";
  const formAmount = watch("amount") || "";
  const formNote = watch("note") || "";
  const formRepayDebtId = watch("repayDebtId") || "";

  const isDebt = formType === "DEBT_LENT" || formType === "DEBT_BORROWED";
  const isRepayment = formType === "DEBT_REPAYMENT";



  // --- AI ASSISTANT STATES ---
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "m1",
      sender: "ai",
      text: "Hello! I am your AI Finance Assistant. 🧠\nYou can type your expenditures or income, and I will automatically parse them. For example:\n* \"Dinner cost 120k techcombank for birthday party\"\n* \"Received salary of 15 million in Techcombank\"\n* \"Borrowed 5m from Nam due next Friday\"",
      time: "21:07",
    }
  ]);
  const [chatInput, setChatInput] = useState("");
  const [isTyping, setIsTyping] = useState(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // --- PAST CHATS HISTORY STATES ---
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyMessages, setHistoryMessages] = useState<Message[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyFilterMode, setHistoryFilterMode] = useState<"day" | "week" | "month" | "year" | "all">("day");

  const getInitialWeekStr = () => {
    const d = new Date();
    const dayNum = d.getDay();
    const diff = d.getDate() - dayNum + (dayNum === 0 ? -6 : 1);
    const monday = new Date(d.setDate(diff));
    
    const target = new Date(monday.valueOf());
    const dayNumber = (monday.getDay() + 6) % 7;
    target.setDate(target.getDate() - dayNumber + 3);
    const firstThursday = target.valueOf();
    target.setMonth(0, 1);
    if (target.getDay() !== 4) {
      target.setMonth(0, 1 + ((4 - target.getDay()) + 7) % 7);
    }
    const weekNum = 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
    return `${monday.getFullYear()}-W${String(weekNum).padStart(2, "0")}`;
  };

  const [selectedHistoryDay, setSelectedHistoryDay] = useState(new Date().toLocaleDateString("en-CA")); // BUG-023: ngày theo giờ máy (en-CA = YYYY-MM-DD), không theo UTC
  const [selectedHistoryWeek, setSelectedHistoryWeek] = useState(getInitialWeekStr());
  const [selectedHistoryMonth, setSelectedHistoryMonth] = useState(new Date().toLocaleDateString("en-CA").substring(0, 7));
  const [selectedHistoryYear, setSelectedHistoryYear] = useState(new Date().getFullYear());

  // Load URL Filter Redirects & Initial Data
  const urlWalletId = searchParams.get("walletId");
  const urlTab = searchParams.get("tab");

  useEffect(() => {
    if (user) {
      fetchInitialData();
    }
  }, [user]);

  useEffect(() => {
    if (urlWalletId && wallets.length > 0) {
      setFilterWalletId(urlWalletId);
      setShowFilters(true);
    }
    if (urlTab === "ai") {
      setActiveTab("ai");
    }
  }, [urlWalletId, urlTab, wallets]);

  // Auto-scroll on new message
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  const fetchInitialData = async () => {
    setLoading(true);
    try {
      // 1. Fetch Wallets
      const { data: walletsData } = await supabase
        .from("wallets")
        .select("*")
        .order("sort_order", { ascending: true, nullsFirst: false }).order("created_at", { ascending: true });
      const wl = walletsData || [];
      setWallets(wl);
      
      const visibleWallets = wl.filter(w => !w.is_hidden);
      if (visibleWallets.length > 0) {
        setValue("walletId", visibleWallets[0].id);
        const secondWallet = visibleWallets[1] || visibleWallets[0];
        setValue("toWalletId", secondWallet.id);
      }

      // 2. Fetch Categories
      const { data: categoriesData } = await supabase
        .from("categories")
        .select("*")
        .order("name", { ascending: true });
      setCategories(categoriesData || []);
      if (categoriesData && categoriesData.length > 0) {
        setValue("categoryId", categoriesData[0].id);
      }

      // 3. Fetch Debt Partners
      const { data: partnersData } = await supabase
        .from("debt_partners")
        .select("id, name")
        .order("name", { ascending: true });
      setDebtPartners(partnersData || []);

      // 4. Fetch Transactions
      await fetchTransactions(wl);
    } catch (err) {
      console.error("Error loading initial data:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchTransactions = async (walletsList?: Wallet[]) => {
    try {
      const activeWallets = walletsList || wallets;
      const { data: txsData } = await supabase
        .from("transactions")
        .select(`
          *,
          categories (name, icon),
          debt_partners (name)
        `)
        .order("created_at", { ascending: false });

      const formattedTxs = (txsData || []).map((tx: any) => ({
        ...tx,
        wallet_name: activeWallets.find(w => w.id === tx.wallet_id)?.name || "Unknown Wallet",
        to_wallet_name: tx.to_wallet_id ? (activeWallets.find(w => w.id === tx.to_wallet_id)?.name || "Unknown Wallet") : undefined,
        category_name: tx.type === "ADJUSTMENT"
          ? "Balance adjustment"
          : tx.type === "TRANSFER"
          ? `Transfer to: ${activeWallets.find(w => w.id === tx.to_wallet_id)?.name || "Unknown"}`
          : (tx.categories?.name || (tx.debt_partners?.name ? `Contact: ${tx.debt_partner_name || tx.debt_partners.name}` : "Uncategorized")),
        dateStr: getGroupDateStr(tx.created_at)
      }));
      setTransactions(formattedTxs);
    } catch (err) {
      console.error("Error fetching transactions:", err);
    }
  };

  const getGroupDateStr = (dateIso: string) => {
    const date = new Date(dateIso);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return "Today, " + date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    } else if (date.toDateString() === yesterday.toDateString()) {
      return "Yesterday, " + date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    } else {
      return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    }
  };

  const largeConfirmQuestion = (type: string, walletName: string) => {
    const w = walletName ? ` ${type === "INCOME" || type === "DEBT_BORROWED" ? "into" : "from"} "${walletName}"` : "";
    switch (type) {
      case "INCOME": return `Did you really receive this amount${w}?`;
      case "DEBT_LENT": return `Did you really lend this amount${w}?`;
      case "DEBT_BORROWED": return `Did you really borrow this amount${w}?`;
      case "DEBT_REPAYMENT": return `Is this repayment really this amount${walletName ? ` (wallet "${walletName}")` : ""}?`;
      default: return `Did you really spend this amount${w}?`;
    }
  };

  const formatCurrency = (val: number) => {
    return val.toLocaleString("en-US") + " VND";
  };

  const formatWalletBalance = (walletId: string, balance?: number | null) => {
    if (balance === undefined || balance === null) return "";
    const w = wallets.find(x => x.id === walletId);
    if (w && (w.is_hidden || w.is_balance_masked)) {
      return "••••••";
    }
    return formatCurrency(balance);
  };

  // --- MANUAL CRUD HANDLERS ---
  const openCreateForm = () => {
    setEditingTx(null);
    const visibleWallets = wallets.filter(w => !w.is_hidden);
    const firstWalletId = visibleWallets[0]?.id || "";
    const secondWalletId = visibleWallets[1]?.id || firstWalletId;
    const firstCatId = categories[0]?.id || "";

    reset({
      description: "",
      amount: "",
      type: "EXPENSE",
      walletId: firstWalletId,
      toWalletId: secondWalletId,
      categoryId: firstCatId,
      partnerId: debtPartners[0]?.id || "",
      newPartnerName: "",
      dueDate: "",
      note: "",
      repayDebtId: ""
    });
    setIsFormOpen(true);
  };

  const openEditForm = (tx: Transaction) => {
    // Dòng điều chỉnh số dư không sửa bằng form giao dịch: sửa số dư ở thẻ ví, hoặc xóa dòng này.
    if (tx.type === "ADJUSTMENT") {
      customToast.confirm(
        "Balance adjustments are changed from the wallet card on the Dashboard. Delete this adjustment instead?",
        async () => { await runDelete(tx.id); },
        { confirmLabel: "Delete", variant: "danger" }
      );
      return;
    }
    setEditingTx(tx);
    reset({
      description: tx.description,
      amount: Math.abs(tx.amount).toString(),
      type: tx.type,
      walletId: tx.wallet_id,
      toWalletId: tx.to_wallet_id || "",
      categoryId: tx.category_id || "",
      note: tx.note || "",
      dueDate: tx.due_date ? tx.due_date.split("T")[0] : "",
      partnerId: tx.debt_partner_id || "",
      newPartnerName: "",
      repayDebtId: tx.repays_transaction_id || ""
    });
    setIsFormOpen(true);
  };

  // Lưu form qua hàm DB save_transaction: kiểm tra số dư âm, tạo đối tác mới, gắn khoản trả vào nợ gốc đều làm ở DB
  // trong cùng một transaction (N3). Không còn kiểm tra số dư ở client.
  const handleSaveForm = handleSubmit(async (data) => {
    if (!user || submitting) return;

    const isDebt = data.type === "DEBT_LENT" || data.type === "DEBT_BORROWED";
    const isRepayment = data.type === "DEBT_REPAYMENT";
    const isTransfer = data.type === "TRANSFER";
    const amt = parseVndInput(data.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setError("amount", { message: "Amount must be a whole number greater than 0" });
      return;
    }

    const isNewPartner = isDebt && data.partnerId === "NEW";
    const row: SaveRow = {
      ...(editingTx ? { id: editingTx.id } : {}),
      type: data.type as SaveRow["type"],
      amount: amt,
      wallet_id: data.walletId,
      to_wallet_id: isTransfer ? data.toWalletId || null : null,
      category_id: (!isDebt && !isRepayment && !isTransfer) ? (data.categoryId || null) : null,
      debt_partner_id: (isDebt && !isNewPartner) ? (data.partnerId || null) : null,
      new_partner_name: isNewPartner ? (data.newPartnerName?.trim() || null) : null,
      repays_transaction_id: isRepayment ? (data.repayDebtId || null) : null,
      split: isRepayment && !editingTx,
      due_date: (isDebt && data.dueDate) ? new Date(data.dueDate).toISOString() : null,
      description: data.description.trim(),
      note: data.note?.trim() || null,
    };

    const doSave = async (write: SaveWrite, merged: boolean) => {
      setSubmitting(true);
      try {
        const ids = await write();
        setIsFormOpen(false);
        await refreshAfterWrite();
        customToast.success(merged ? "Bank entry updated!" : editingTx ? "Transaction updated!" : "Transaction saved!");
        return ids;
      } catch (err) {
        console.error("Error saving transaction:", err);
        customToast.error(describeMoneyError(err));
        return null;
      } finally {
        setSubmitting(false);
      }
    };
    const start = () => saveWithTwinCheck([row], doSave);

    // Sửa giao dịch cũ: chỉ hỏi khi số tiền hoặc loại đổi (sửa ghi chú của khoản 10 triệu thì không hỏi).
    if (needsLargeConfirm(row.type, amt) && (!editingTx || Number(editingTx.amount) !== amt || editingTx.type !== row.type)) {
      setLargeConfirm({ type: row.type, amount: amt, walletName: wallets.find(w => w.id === row.wallet_id)?.name || "", onConfirm: start });
    } else {
      await start();
    }
  });

  // Q39: trước khi lưu MỚI một khoản thu/chi, nếu ngân hàng đã ghi khoản này (cùng ví, số tiền, ±2 giờ) thì hỏi
  // cập nhật dòng ngân hàng hay vẫn ghi mới. Sửa giao dịch cũ (có id) và loại khác thì lưu thẳng.
  const saveWithTwinCheck = async (rows: SaveRow[], save: (write: SaveWrite, merged: boolean) => Promise<string[] | null>) => {
    const plain: SaveWrite = () => saveTransactions(supabase, rows);
    // Cập nhật dòng ngân hàng: chỉ đổi danh mục/mô tả/ghi chú qua hàm DB, không gửi lại số tiền (không thể đưa về số cũ).
    const mergeInto = async (t: SyncedTwin) => {
      await updateTransactionDetails(supabase, t.id, rows[0]);
      await markSyncReviewed(supabase, [t.id]).catch(() => {}); // chỉ để thẻ Dashboard bớt một dòng
      return [t.id];
    };
    const walletName = (t: SyncedTwin) => wallets.find(w => w.id === t.wallet_id)?.name || "";

    setSubmitting(true);
    const twin = rows.length === 1 ? await findSyncedTwin(supabase, rows[0]) : null;
    setSubmitting(false);
    if (twin) {
      setTwinConfirm({
        twin, walletName: walletName(twin), late: false,
        onUpdate: async () => { await save(() => mergeInto(twin), true); },
        onNew: async () => { await save(plain, false); },
      });
      return;
    }
    const ids = await save(plain, false);
    if (!ids || ids.length !== 1 || rows.length !== 1) return;
    // BUG-041: ngân hàng có thể ghi cùng khoản ĐÚNG LÚC anh lưu (hai bên chưa thấy nhau). Kiểm lại một lần sau khi lưu;
    // có thì hỏi: bỏ dòng vừa ghi (giữ dòng ngân hàng, lấy mô tả/danh mục của anh) hay giữ cả hai.
    const late = await findSyncedTwin(supabase, rows[0]);
    if (!late) return;
    setTwinConfirm({
      twin: late, walletName: walletName(late), late: true,
      onUpdate: async () => {
        await save(async () => {
          // Dòng của anh có thể vừa được một thông báo KHÁC khớp vào (khoản thật thứ hai): xóa nó là mất tiền (reviewer #1).
          // shortcut: đọc rồi xóa là 2 lệnh, còn khe rất nhỏ; đóng hẳn cần một hàm DB làm cả hai.
          const { data: mine } = await supabase.from("transactions").select("bank_matched_at").eq("id", ids[0]).maybeSingle();
          if (mine?.bank_matched_at) throw new MoneyError("ALREADY_MATCHED");
          await deleteTransaction(supabase, ids[0]);
          return mergeInto(late);
        }, true);
      },
      onNew: async () => {},
    });
  };

  // Tải lại giao dịch, ví (số dư) và đối tác sau mỗi lần ghi
  const refreshAfterWrite = async () => {
    const { data: walletsData } = await supabase.from("wallets").select("*").order("sort_order", { ascending: true, nullsFirst: false }).order("created_at", { ascending: true });
    const wl = walletsData || wallets;
    setWallets(wl);
    await fetchTransactions(wl);
    const { data: partnersData } = await supabase.from("debt_partners").select("id, name").order("name", { ascending: true });
    setDebtPartners(partnersData || []);
  };

  const runDelete = async (id: string) => {
    setSubmitting(true);
    try {
      await deleteTransaction(supabase, id);
      setIsFormOpen(false);
      await refreshAfterWrite();
      customToast.success("Transaction deleted successfully!");
    } catch (err) {
      console.error("Error deleting transaction:", err);
      customToast.error(describeMoneyError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTx = async (id: string) => {
    customToast.confirm(
      "Are you sure you want to delete this transaction?",
      async () => { await runDelete(id); },
      { confirmLabel: "Delete", variant: "danger" }
    );
  };

  // Các khoản còn nợ của đối tác đang chọn trong form (cũ nhất trước). Khi sửa một lần trả, luôn giữ khoản gốc của nó.
  const formOpenDebts = (isRepayment && formPartnerId && formPartnerId !== "NEW")
    ? (() => {
        const list = openDebts(transactions, formPartnerId);
        if (editingTx?.repays_transaction_id && !list.some(d => d.id === editingTx.repays_transaction_id)) {
          const orig = transactions.find(t => t.id === editingTx.repays_transaction_id);
          if (orig) {
            const paid = transactions.filter(t => t.repays_transaction_id === orig.id).reduce((s2, t) => s2 + Number(t.amount), 0);
            list.unshift({ id: orig.id, type: orig.type as "DEBT_LENT" | "DEBT_BORROWED", principal: Number(orig.amount), paid,
              remaining: Math.max(0, Number(orig.amount) - paid), overpaid: Math.max(0, paid - Number(orig.amount)),
              tag: "PAID", overdue: false, repayments: [] });
          }
        }
        return list;
      })()
    : [];

  const debtLabel = (debtId: string) => {
    const d = transactions.find(t => t.id === debtId);
    if (!d) return "Debt";
    const kind = d.type === "DEBT_LENT" ? "You lent" : "You borrowed";
    return `${d.description || kind} (${kind.toLowerCase()} ${formatCurrency(Number(d.amount))}, ${new Date(d.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })})`;
  };

  // Mặc định chọn khoản cũ nhất khi đổi đối tác (spec debts.md)
  useEffect(() => {
    if (!isFormOpen || !isRepayment || editingTx) return;
    if (!formOpenDebts.some(d => d.id === formRepayDebtId)) {
      setValue("repayDebtId", formOpenDebts[0]?.id || "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFormOpen, isRepayment, formPartnerId, transactions]);

  // Xem trước cách chia khi số tiền lớn hơn số còn nợ (chỉ khi tạo mới)
  useEffect(() => {
    const amt = parseVndInput(formAmount);
    if (!isFormOpen || !isRepayment || editingTx || !formRepayDebtId || !Number.isFinite(amt) || amt <= 0) {
      setRepayPreview(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const plan = await planRepayment(supabase, formRepayDebtId, amt);
        if (!cancelled) setRepayPreview(plan);
      } catch {
        if (!cancelled) setRepayPreview(null);
      }
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [isFormOpen, isRepayment, editingTx, formRepayDebtId, formAmount]);

  // --- CHAT AI PARSING WITH PERSISTED MESSAGES LOGGING ---
  const handleSendMessage = async () => {
    if (!chatInput.trim() || !user) return;

    const userText = chatInput;
    const userTime = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
    
    // Save user message to client state & DB
    setChatInput("");
    setIsTyping(true);

    try {
      // Log User message in Supabase
      const { data: userMsgData } = await supabase.from("chat_messages").insert({
        user_id: user.id,
        sender: "user",
        text: userText
      }).select().single();

      const userMsgId = userMsgData?.id || `msg-user-${Date.now()}`;
      setMessages((prev) => [...prev, {
        id: userMsgId,
        sender: "user",
        text: userText,
        time: userTime
      }]);

      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(await authHeaders()) },
        body: JSON.stringify({
          message: userText,
          wallets: wallets.filter(w => !w.is_hidden).map((w) => w.name),
          categories: categories.map((c) => ({ name: c.name, type: c.type })),
          partners: debtPartners.map((p) => p.name),
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({})); // phản hồi lỗi có thể không phải JSON (502 của Vercel)
        throw Object.assign(new Error(errData.error || `HTTP ${response.status}`), { aiFailure: { status: response.status, code: errData.code } });
      }

      const result = await response.json();
      const aiTime = new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

      const confirmationCardData = {
        type: result.type,
        amount: result.amount,
        wallet: result.wallet,
        to_wallet: result.to_wallet || undefined,
        category: result.category,
        description: result.description,
        partner: result.partner || undefined,
        due_date: result.due_date || undefined,
        note: (result.note && result.note.toLowerCase() !== "null" && result.note.toLowerCase() !== "none" && result.note !== ".") ? result.note : undefined,
        repayment_direction: result.repayment_direction || null,
        paid_on_behalf: result.paid_on_behalf === true,
        ...(result.type === "DEBT_REPAYMENT"
          ? await previewAiRepayment(result.partner || null, result.repayment_direction || null, Number(result.amount))
          : {}),
        ...(!(Number(result.amount) > 0)
          ? { repayment_error: `I couldn't read the amount. Try again with a number, e.g. "lunch 30k".` }
          : {}),
        ...(result.error ? { repayment_error: result.error } : {}),
        wallet_guessed: result.wallet_guessed === true,
        status: "pending" as const,
      };

      // Save AI message and confirmation card to DB
      const { data: aiMsgData } = await supabase.from("chat_messages").insert({
        user_id: user.id,
        sender: "ai",
        text: "I have analyzed your statement. Please confirm the transaction card details below to save it:",
        confirmation_card: confirmationCardData
      }).select().single();

      const aiMsgId = aiMsgData?.id || `msg-ai-${Date.now()}`;
      
      setMessages((prev) => [...prev, {
        id: aiMsgId,
        dbId: aiMsgData?.id,
        sender: "ai",
        text: "I have analyzed your statement. Please confirm the transaction card details below to save it:",
        time: aiTime,
        confirmationCard: confirmationCardData
      }]);
    } catch (err: any) {
      console.error("AI Assistant Error:", err);
      const errText = aiErrorMessage(err?.aiFailure ?? { network: err instanceof TypeError });
      
      // Save AI error log in Supabase
      const { data: aiErrData } = await supabase.from("chat_messages").insert({
        user_id: user.id,
        sender: "ai",
        text: errText
      }).select().single();

      setMessages((prev) => [...prev, {
        id: aiErrData?.id || `msg-ai-err-${Date.now()}`,
        sender: "ai",
        text: errText,
        time: new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
      }]);
    } finally {
      setIsTyping(false);
    }
  };

  // Thẻ trả nợ từ AI: chọn khoản cũ nhất còn nợ theo đúng chiều, rồi xem trước cách chia (spec debts.md, D8).
  const previewAiRepayment = async (
    partnerName: string | null,
    dir: RepaymentDirection | null,
    amount: number
  ): Promise<{ repayment_plan?: { debt_id: string; amount: number; label: string }[]; repayment_error: string | null }> => {
    const partner = partnerName ? debtPartners.find(p => p.name.toLowerCase() === partnerName.toLowerCase()) : null;
    if (!partner) {
      return { repayment_error: `No unpaid debts with "${partnerName || "this person"}". Record the loan first.` };
    }
    if (!dir) {
      return { repayment_error: `I couldn't tell who paid whom. Try "${partner.name} paid me 50k" or "I paid ${partner.name} 50k".` };
    }
    const debt = pickOldestOpenDebt(transactions, partner.id, dir);
    if (!debt) {
      return {
        repayment_error: dir === "THEY_PAY_ME"
          ? `${partner.name} doesn't owe you anything right now.`
          : `You don't owe ${partner.name} anything right now.`
      };
    }
    try {
      const plan = await planRepayment(supabase, debt.id, amount);
      return { repayment_plan: plan.map(p => ({ ...p, label: debtLabel(p.debt_id) })), repayment_error: null };
    } catch (err) {
      return { repayment_error: describeMoneyError(err) };
    }
  };

  // Bỏ dòng "đi vay" của thẻ trả hộ (Q21: người dùng xóa được một dòng trên thẻ trước khi Lưu)
  const dropPaidOnBehalf = (msgId: string) => {
    setMessages(prev => prev.map(m => m.id === msgId && m.confirmationCard
      ? { ...m, confirmationCard: { ...m.confirmationCard, paid_on_behalf: false } }
      : m));
  };

  const handleConfirmCard = async (msgId: string, action: "save" | "cancel") => {
    if (!user || submitting) return;

    const targetMsg = messages.find(m => m.id === msgId);
    if (!targetMsg || !targetMsg.confirmationCard) return;
    const card = targetMsg.confirmationCard;

    if (action === "cancel") {
      const updatedCard = { ...card, status: "cancelled" as const };
      if (targetMsg.dbId) {
        await supabase.from("chat_messages").update({ confirmation_card: updatedCard }).eq("id", targetMsg.dbId);
      }
      setMessages((prev) =>
        prev.map((msg) => msg.id === msgId && msg.confirmationCard
          ? { ...msg, text: `❌ Transaction cancelled. Feel free to type another request.`, confirmationCard: updatedCard }
          : msg)
      );
      return;
    }

    if (card.repayment_error) {
      customToast.error(card.repayment_error);
      return;
    }

    const isActualDebt = card.type === "DEBT_LENT" || card.type === "DEBT_BORROWED";
    const needsPartner = isActualDebt || (card.type === "EXPENSE" && card.paid_on_behalf);
    const matchedPartner = card.partner
      ? debtPartners.find(p => p.name.toLowerCase() === card.partner!.toLowerCase()) || null
      : null;

    const visibleWallets = wallets.filter(w => !w.is_hidden); // AI chỉ được gửi tên ví không ẩn
    const wId = visibleWallets.find(w => w.name.toLowerCase() === card.wallet.toLowerCase())?.id || visibleWallets[0]?.id || "";
    if (!wId) {
      customToast.error("Create a wallet first.");
      return;
    }
    let cId: string | null = null;
    if ((card.type === "EXPENSE" || card.type === "INCOME") && card.category) {
      cId = categories.find(c => c.name.toLowerCase() === card.category!.toLowerCase())?.id || null; // BUG-009: không đoán danh mục
    }
    const toWalletId = card.type === "TRANSFER" && card.to_wallet
      ? wallets.find(w => w.name.toLowerCase() === card.to_wallet!.toLowerCase())?.id || null
      : null;

    const buildRows = (): SaveRow[] => {
      if (card.type === "EXPENSE" && card.paid_on_behalf && card.partner) {
        return paidOnBehalfRows({
          amount: card.amount, walletId: wId, categoryId: cId, description: card.description, note: card.note || null,
          partnerId: matchedPartner?.id || null, newPartnerName: matchedPartner ? null : card.partner.trim(),
        });
      }
      if (card.type === "DEBT_REPAYMENT") {
        return [{
          type: "DEBT_REPAYMENT", amount: card.amount, wallet_id: wId,
          repays_transaction_id: card.repayment_plan?.[0]?.debt_id || null, split: true,
          description: card.description, note: card.note || null,
        }];
      }
      return [{
        type: card.type as SaveRow["type"],
        amount: card.amount,
        wallet_id: wId,
        to_wallet_id: toWalletId,
        category_id: cId,
        debt_partner_id: isActualDebt ? matchedPartner?.id || null : null,
        new_partner_name: isActualDebt && !matchedPartner ? card.partner?.trim() || null : null,
        due_date: (isActualDebt && card.due_date) ? new Date(card.due_date).toISOString() : null,
        description: card.description,
        note: card.note || null,
      }];
    };

    const saveAICard = async (write: SaveWrite, merged: boolean) => {
      setSubmitting(true);
      try {
        const ids = await write();
        await refreshAfterWrite();

        const updatedCard = { ...card, status: "saved" as const };
        if (targetMsg.dbId) {
          await supabase.from("chat_messages").update({ confirmation_card: updatedCard }).eq("id", targetMsg.dbId);
        }

        let successText = `✅ Saved transaction **${card.description}** successfully!\nAmount: ${formatCurrency(card.amount)} in **${card.wallet}** wallet.`;
        if (card.type === "TRANSFER" && card.to_wallet) {
          successText = `✅ Transfer recorded successfully!\nAmount: ${formatCurrency(card.amount)} from **${card.wallet}** → **${card.to_wallet}**.`;
        } else if (card.type === "EXPENSE" && card.paid_on_behalf && card.partner) {
          successText = `✅ Saved **${card.description}** (${formatCurrency(card.amount)}) paid by **${card.partner}**.\nYou now owe ${card.partner} ${formatCurrency(card.amount)}. Your wallet balance didn't change.`;
        } else if (card.type === "DEBT_REPAYMENT" && card.partner) {
          successText = `✅ Recorded repayment of ${formatCurrency(card.amount)} with **${card.partner}** in **${card.wallet}** wallet.`;
        } else if (isActualDebt && card.partner) {
          const actionLabel = card.type === "DEBT_LENT" ? "lent to" : "borrowed from";
          successText = `✅ Recorded debt successfully!\nAmount: ${formatCurrency(card.amount)} in **${card.wallet}** wallet ${actionLabel} **${card.partner}**.`;
        } else if (card.category) {
          successText += ` (Category: ${card.category}).`;
        }
        if (merged) successText = `✅ The bank had already recorded this. Updated that entry with **${card.description}** (${formatCurrency(card.amount)}), no money was added twice.`;
        if (card.note) successText += `\nNote: *"${card.note}"*`;
        if (card.due_date) successText += `\nDue Date: *"${new Date(card.due_date).toLocaleDateString()}"*`;

        setMessages((prev) => prev.map((msg) => msg.id === msgId && msg.confirmationCard
          ? { ...msg, text: successText, confirmationCard: updatedCard }
          : msg));
        customToast.success(merged ? "Bank entry updated!" : `Transaction "${card.description}" saved!`);
        return ids;
      } catch (err) {
        console.error("Error saving AI card:", err);
        customToast.error(describeMoneyError(err));
        return null;
      } finally {
        setSubmitting(false);
      }
    };

    const confirmPartnerThenSave = async () => {
      if (needsPartner && card.partner && !matchedPartner) {
        // Tên đối tác do AI đoán: hỏi lại trước khi tạo. Đối tác và giao dịch được ghi cùng lúc.
        setPartnerConfirmData({
          partnerName: card.partner.trim(),
          onConfirm: () => saveWithTwinCheck(buildRows(), saveAICard),
          onCancel: () => {}
        });
      } else {
        await saveWithTwinCheck(buildRows(), saveAICard);
      }
    };

    if (needsLargeConfirm(card.type, Number(card.amount))) {
      const walletName = wallets.find(w => w.id === wId)?.name || card.wallet;
      // Người khác trả hộ: ví không đổi, thực chất là đi vay, nên hỏi theo câu của DEBT_BORROWED.
      const askType = card.type === "EXPENSE" && card.paid_on_behalf ? "DEBT_BORROWED" : card.type;
      setLargeConfirm({ type: askType, amount: Number(card.amount), walletName: askType === card.type ? walletName : "", onConfirm: confirmPartnerThenSave });
    } else {
      await confirmPartnerThenSave();
    }
  };

  // Fetch AI Chat messages history on-demand
  const fetchChatHistory = async () => {
    if (!user) return;
    setHistoryLoading(true);
    try {
      // BUG-023: lấy 250 tin MỚI nhất rồi đảo lại cho đúng thứ tự đọc (trước đây lấy 250 tin cũ nhất)
      let query = supabase.from("chat_messages").select("*").order("created_at", { ascending: false });
      
      if (historyFilterMode !== "all") {
        let start: Date;
        let end: Date;

        if (historyFilterMode === "day") {
          const dateParts = selectedHistoryDay.split("-").map(Number);
          start = new Date(dateParts[0], dateParts[1] - 1, dateParts[2], 0, 0, 0, 0);
          end = new Date(dateParts[0], dateParts[1] - 1, dateParts[2], 23, 59, 59, 999);
        } else if (historyFilterMode === "week") {
          const range = getWeekDateRange(selectedHistoryWeek);
          start = range.start;
          end = range.end;
        } else if (historyFilterMode === "month") {
          const range = getMonthDateRange(selectedHistoryMonth);
          start = range.start;
          end = range.end;
        } else { // "year"
          const range = getYearDateRange(Number(selectedHistoryYear));
          start = range.start;
          end = range.end;
        }

        query = query.gte("created_at", start.toISOString()).lte("created_at", end.toISOString());
      }

      const { data } = await query.limit(250);

      const formatted = (data || []).reverse().map((msg: any) => ({
        id: msg.id,
        sender: msg.sender,
        text: msg.text,
        time: new Date(msg.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
        confirmationCard: msg.confirmation_card ? {
          type: msg.confirmation_card.type,
          amount: Number(msg.confirmation_card.amount),
          wallet: msg.confirmation_card.wallet,
          to_wallet: msg.confirmation_card.to_wallet,
          category: msg.confirmation_card.category,
          description: msg.confirmation_card.description,
          partner: msg.confirmation_card.partner,
          due_date: msg.confirmation_card.due_date,
          note: msg.confirmation_card.note,
          status: msg.confirmation_card.status
        } : undefined
      }));

      setHistoryMessages(formatted);
    } catch (err) {
      console.error("Error loading chat history:", err);
      customToast.error("Failed to load chat history.");
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (historyOpen) {
      fetchChatHistory();
    }
  }, [historyOpen, historyFilterMode, selectedHistoryDay, selectedHistoryWeek, selectedHistoryMonth, selectedHistoryYear]);

  // Markdown Render
  const renderMessageText = (text: string) => {
    const lines = text.split("\n");
    return (
      <div className="space-y-1">
        {lines.map((line, idx) => {
          let content: React.ReactNode = line;
          const isBullet = line.startsWith("* ") || line.startsWith("- ");
          const cleanLine = isBullet ? line.substring(2) : line;

          const boldParts = cleanLine.split(/\*\*([^*]+)\*\*/g);
          if (boldParts.length > 1) {
            content = boldParts.map((part, pIdx) => {
              if (pIdx % 2 === 1) {
                return <strong key={pIdx} className="font-extrabold text-slate-900 dark:text-white">{part}</strong>;
              }
              return parseItalic(part);
            });
          } else {
            content = parseItalic(cleanLine);
          }

          if (isBullet) {
            return (
              <div key={idx} className="flex items-start gap-2 ml-4 my-0.5 animate-fade-in">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mt-1.5 shrink-0" />
                <span className="flex-1">{content}</span>
              </div>
            );
          }

          return (
            <p key={idx} className="min-h-[1em]">
              {content}
            </p>
          );
        })}
      </div>
    );
  };

  const parseItalic = (text: string): React.ReactNode => {
    const parts = text.split(/\*([^*]+)\*/g);
    if (parts.length > 1) {
      return parts.map((part, idx) => {
        if (idx % 2 === 1) {
          return (
            <span key={idx} className="font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1 py-0.5 rounded mx-0.5">
              {part}
            </span>
          );
        }
        return part;
      });
    }
    return text;
  };

  // --- FILTERS & SEARCH PROCESS ---
  const filteredTransactions = transactions.filter((tx) => {
    const matchesWallet = filterWalletId === "All" || tx.wallet_id === filterWalletId || tx.to_wallet_id === filterWalletId;
    const matchesCategory = filterCategoryId === "All" || tx.category_id === filterCategoryId;
    const matchesType = filterType === "All" || tx.type === filterType;
    const matchesPartner = filterPartnerId === "All" || tx.debt_partner_id === filterPartnerId;
    
    let matchesDate = true;
    const txDate = new Date(tx.created_at);
    if (filterStartDate) {
      const start = new Date(filterStartDate);
      start.setHours(0, 0, 0, 0);
      matchesDate = matchesDate && txDate >= start;
    }
    if (filterEndDate) {
      const end = new Date(filterEndDate);
      end.setHours(23, 59, 59, 999);
      matchesDate = matchesDate && txDate <= end;
    }

    const matchesSearch = 
      tx.description.toLowerCase().includes(searchQuery.toLowerCase()) || 
      (tx.category_name && tx.category_name.toLowerCase().includes(searchQuery.toLowerCase())) ||
      (tx.note && tx.note.toLowerCase().includes(searchQuery.toLowerCase()));
    
    return matchesWallet && matchesCategory && matchesType && matchesPartner && matchesDate && matchesSearch;
  });

  // Calculate Pagination slices
  const totalItems = filteredTransactions.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage) || 1;
  const paginatedTransactions = filteredTransactions.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  // Group Paginated Transactions by Date string
  const groupedTransactions: { [key: string]: Transaction[] } = {};
  paginatedTransactions.forEach((tx) => {
    const groupKey = tx.dateStr || "Unknown Date";
    if (!groupedTransactions[groupKey]) {
      groupedTransactions[groupKey] = [];
    }
    groupedTransactions[groupKey].push(tx);
  });

  const getCategoryIconComponent = (iconName?: string | null) => {
    switch (iconName) {
      case "Coffee": return Coffee;
      case "ShoppingBag": return ShoppingBag;
      case "Home": return Home;
      case "Car": return Car;
      case "Activity": return Activity;
      case "BookOpen": return BookOpen;
      case "Gamepad2": return Gamepad2;
      case "DollarSign": return DollarSign;
      case "TrendingUp": return TrendingUp;
      case "Gift": return Gift;
      default: return Tag;
    }
  };

  const getTxIconComponent = (tx: Transaction) => {
    if (tx.type === "ADJUSTMENT") return SlidersHorizontal;
    if (tx.type === "TRANSFER") return ArrowRight;
    if (tx.type === "DEBT_LENT" || tx.type === "DEBT_BORROWED") return TrendingUp;
    if (tx.type === "DEBT_REPAYMENT") return UserCheck;
    
    const cat = categories.find(c => c.id === tx.category_id);
    return getCategoryIconComponent(cat?.icon);
  };

  // Convert categories list to select choices
  const categoryFilterOptions = [
    { value: "All", label: "All Categories" },
    ...categories.map((c) => ({
      value: c.id,
      label: c.name,
      icon: getCategoryIconComponent(c.icon)
    }))
  ];

  const walletFilterOptions = [
    { value: "All", label: "All Wallets", icon: WalletIcon },
    ...wallets.map((w) => ({
      value: w.id,
      label: `${w.name} ${w.is_hidden ? "[Hidden]" : ""}`,
      icon: w.is_credit_card ? CreditCard : w.is_hidden ? EyeOff : WalletIcon
    }))
  ];

  const typeFilterOptions = [
    { value: "All", label: "All Types" },
    { value: "EXPENSE", label: "Expense" },
    { value: "INCOME", label: "Income" },
    { value: "TRANSFER", label: "Transfer" },
    { value: "DEBT_LENT", label: "Lent" },
    { value: "DEBT_BORROWED", label: "Borrowed" },
    { value: "DEBT_REPAYMENT", label: "Repayment" },
    { value: "ADJUSTMENT", label: "Adjustment" }
  ];

  const partnerFilterOptions = [
    { value: "All", label: "All Partners" },
    ...debtPartners.map((dp) => ({
      value: dp.id,
      label: dp.name
    }))
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-background text-foreground relative">
      
      {/* 1. TAB CONTROLLER */}
      <div className="pt-3 shrink-0">
        <div className="flex p-1 bg-card border border-border rounded-2xl max-w-sm mx-auto shadow-sm">
          <button
            onClick={() => setActiveTab("history")}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-xl transition-all duration-200 cursor-pointer ${
              activeTab === "history" 
                ? "bg-accent text-foreground shadow-sm border border-border" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <History className="h-4 w-4" />
            History
          </button>
          <button
            onClick={() => setActiveTab("ai")}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 text-xs font-semibold rounded-xl transition-all duration-200 cursor-pointer ${
              activeTab === "ai" 
                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-bold border border-emerald-500/20" 
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sparkles className="h-4 w-4" />
            AI Assistant
          </button>
        </div>
      </div>

      {/* 2. TAB CONTENT PANES */}
      <div className="flex-1 overflow-y-auto min-h-0 py-5">
        {loading && transactions.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-12 text-xs text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-500 mb-2" />
            <span>Loading transactions database...</span>
          </div>
        ) : (
          <>
            {/* --- TAB 1: HISTORY --- */}
            {activeTab === "history" && (
              <div className="space-y-4 max-w-2xl mx-auto px-2">
                
                {/* Search Input, Filter Toggle & Manual Add Button */}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Search transactions..."
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="w-full bg-card border border-border rounded-xl py-2.5 pl-10 pr-4 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-emerald-500/40"
                    />
                  </div>
                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`p-2.5 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                      showFilters 
                        ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-500" 
                        : "bg-card border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </button>
                  <button
                    onClick={openCreateForm}
                    data-testid="add-tx"
                    className="flex items-center gap-1.5 px-3.5 py-2.5 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 rounded-xl text-xs font-bold shadow-md shadow-emerald-500/10 transition-all cursor-pointer shrink-0"
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" />
                    <span className="hidden sm:inline">Add</span>
                  </button>
                </div>

                {/* Expandable Advanced Filter Grid */}
                {showFilters && (
                  <div className="p-4 rounded-2xl bg-card border border-border grid grid-cols-1 sm:grid-cols-2 gap-3.5 animate-fade-in text-foreground">
                    <div>
                      <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">Wallet Account</label>
                      <Select
                        value={filterWalletId}
                        onValueChange={(val) => {
                          setFilterWalletId(val);
                          setCurrentPage(1);
                        }}
                        options={walletFilterOptions}
                      />
                    </div>

                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Category</label>
                        <Link 
                          href="/categories"
                          className="text-[8px] text-emerald-500 hover:underline font-bold"
                        >
                          Manage
                        </Link>
                      </div>
                      <Select
                        value={filterCategoryId}
                        onValueChange={(val) => {
                          setFilterCategoryId(val);
                          setCurrentPage(1);
                        }}
                        options={categoryFilterOptions}
                      />
                    </div>

                    <div>
                      <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">Transaction Type</label>
                      <Select
                        value={filterType}
                        onValueChange={(val) => {
                          setFilterType(val);
                          setCurrentPage(1);
                          if (val !== "DEBT_LENT" && val !== "DEBT_BORROWED" && val !== "DEBT_REPAYMENT") {
                            setFilterPartnerId("All");
                          }
                        }}
                        options={typeFilterOptions}
                      />
                    </div>

                    {(filterType === "DEBT_LENT" || filterType === "DEBT_BORROWED" || filterType === "DEBT_REPAYMENT") && (
                      <div>
                        <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">Debt Partner</label>
                        <Select
                          value={filterPartnerId}
                          onValueChange={(val) => {
                            setFilterPartnerId(val);
                            setCurrentPage(1);
                          }}
                          options={partnerFilterOptions}
                        />
                      </div>
                    )}

                    <div className="sm:col-span-2 grid grid-cols-2 gap-2 pt-1.5 border-t border-dashed border-border">
                      <div>
                        <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">Start Date</label>
                        <input
                          type="date"
                          value={filterStartDate}
                          onChange={(e) => {
                            setFilterStartDate(e.target.value);
                            setCurrentPage(1);
                          }}
                          className="w-full bg-background border border-border rounded-xl p-2.5 text-xs text-foreground focus:outline-none focus:border-emerald-500/40"
                        />
                      </div>
                      <div>
                        <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block mb-1">End Date</label>
                        <input
                          type="date"
                          value={filterEndDate}
                          onChange={(e) => {
                            setFilterEndDate(e.target.value);
                            setCurrentPage(1);
                          }}
                          className="w-full bg-background border border-border rounded-xl p-2.5 text-xs text-foreground focus:outline-none focus:border-emerald-500/40"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* List grouped by date */}
                {Object.keys(groupedTransactions).length > 0 ? (
                  <div className="space-y-5">
                    {Object.keys(groupedTransactions).map((date) => (
                      <div key={date} className="space-y-2">
                        <h4 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider px-1">{date}</h4>
                        <div className="space-y-2">
                          {groupedTransactions[date].map((tx) => {
                            const Icon = getTxIconComponent(tx);
                            // Dấu theo ảnh hưởng thật lên ví (trả nợ và điều chỉnh có thể + hoặc −). Đang lọc theo ví đích của
                            // một lần chuyển thì hiện +.
                            const effect = txWalletEffect(tx, filterWalletId !== "All" ? filterWalletId : undefined);
                            const isExpense = effect < 0;
                            const amtVal = Number(tx.amount);

                            return (
                              <div 
                                key={tx.id}
                                onClick={() => openEditForm(tx)}
                                className="flex items-center justify-between p-3.5 rounded-2xl bg-card border border-border hover:border-muted-foreground/35 hover:shadow-sm hover:scale-[1.005] active:scale-[0.995] transition-all cursor-pointer text-foreground"
                              >
                                <div className="flex items-center gap-3">
                                  <div className={`p-2.5 rounded-xl ${
                                    isExpense 
                                      ? "bg-rose-500/10 text-rose-550" 
                                      : "bg-emerald-500/10 text-emerald-500"
                                  }`}>
                                    <Icon className="h-4 w-4" />
                                  </div>
                                  <div>
                                    <h5 className="text-xs font-semibold flex items-center gap-1.5 flex-wrap">
                                      {tx.description}
                                      {tx.type === "ADJUSTMENT" && (
                                        <span className="text-[8px] font-semibold bg-slate-500/10 text-slate-600 dark:text-slate-300 border border-slate-500/20 px-1.5 py-0.5 rounded-full">
                                          Adjustment
                                        </span>
                                      )}
                                      {tx.source === "notification" && (
                                        <span className="text-[8px] font-semibold bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5">
                                          <Bell className="h-2 w-2" />
                                          Synced
                                        </span>
                                      )}
                                      {tx.bank_matched_at && (
                                        <span title="Confirmed by a bank notification" className="text-[8px] font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded-full">
                                          Bank ✓
                                        </span>
                                      )}
                                    </h5>
                                    <div className="flex items-center gap-1.5 mt-0.5 text-[9px] text-muted-foreground">
                                      <span>{new Date(tx.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</span>
                                      <span>•</span>
                                      <span>
                                        {tx.wallet_name}
                                        {tx.wallet_balance_after !== undefined && tx.wallet_balance_after !== null && (
                                          <span className="text-[8px] text-muted-foreground/70 ml-1">
                                            ({formatWalletBalance(tx.wallet_id, tx.wallet_balance_after)})
                                          </span>
                                        )}
                                      </span>
                                      {tx.to_wallet_name && (
                                        <>
                                          <ArrowRight className="h-2 w-2 mx-0.5 inline" />
                                          <span>
                                            {tx.to_wallet_name}
                                            {tx.to_wallet_balance_after !== undefined && tx.to_wallet_balance_after !== null && (
                                              <span className="text-[8px] text-muted-foreground/70 ml-1">
                                                ({formatWalletBalance(tx.to_wallet_id!, tx.to_wallet_balance_after)})
                                              </span>
                                            )}
                                          </span>
                                        </>
                                      )}
                                    </div>
                                    
                                    {tx.note && (
                                      <p className="text-[9px] text-muted-foreground/80 italic mt-1 font-medium bg-accent/40 px-1.5 py-0.5 rounded inline-block">
                                        Note: "{tx.note}"
                                      </p>
                                    )}

                                    {tx.due_date && tx.status !== "COMPLETED" && (
                                      <p className="text-[9px] text-yellow-600 dark:text-yellow-400 font-bold bg-yellow-500/10 px-1.5 py-0.5 rounded inline-block mt-1">
                                        Due: {new Date(tx.due_date).toLocaleDateString()}
                                      </p>
                                    )}
                                  </div>
                                </div>
                                <div className="text-right">
                                  <span className={`text-xs font-bold font-heading ${
                                    isExpense ? "text-rose-500" : "text-emerald-500"
                                  }`}>
                                    {isExpense ? "-" : "+"}{formatCurrency(amtVal)}
                                  </span>
                                  <span className="text-[9px] text-muted-foreground block mt-0.5">{tx.category_name}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ))}

                    {/* Pagination Controls */}
                    {totalPages > 1 && (
                      <div className="flex items-center justify-between border-t border-border pt-4 text-xs">
                        <button
                          onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
                          disabled={currentPage === 1}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground disabled:opacity-50 cursor-pointer"
                        >
                          <ChevronLeft className="h-4 w-4" /> Previous
                        </button>
                        <span className="text-muted-foreground font-medium">
                          Page {currentPage} of {totalPages}
                        </span>
                        <button
                          onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
                          disabled={currentPage === totalPages}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground disabled:opacity-50 cursor-pointer"
                        >
                          Next <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-12 text-center bg-card border border-border border-dashed rounded-2xl">
                    <p className="text-xs text-muted-foreground">No matching transactions found.</p>
                  </div>
                )}
              </div>
            )}



            {/* --- TAB 2: AI ASSISTANT --- */}
            {activeTab === "ai" && (
              <div className="flex flex-col h-full space-y-4 max-w-2xl mx-auto px-2 relative min-h-[450px]">
                
                {/* Header Actions */}
                <div className="flex justify-between items-center bg-card/45 border border-border p-3 rounded-2xl shadow-sm">
                  <div className="flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4 text-emerald-500 animate-pulse" />
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wide">AI Assistant Console</span>
                  </div>
                  <button 
                    onClick={() => setHistoryOpen(true)}
                    className="text-[10px] text-emerald-500 font-bold hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    🕒 Review past chats
                  </button>
                </div>

                {/* Messages display */}
                <div className="flex-1 space-y-4 min-h-[300px]">
                  {messages.map((msg) => {
                    const isAI = msg.sender === "ai";
                    return (
                      <div 
                        key={msg.id} 
                        className={`flex flex-col ${isAI ? "items-start" : "items-end"} space-y-1`}
                      >
                        <span className="text-[8px] text-muted-foreground font-medium px-2">{msg.time}</span>
                        <div 
                          className={`max-w-[85%] p-3.5 rounded-2xl text-xs leading-relaxed ${
                            isAI 
                              ? "bg-card border border-border text-foreground rounded-tl-sm" 
                              : "bg-emerald-500 text-slate-950 font-semibold rounded-tr-sm shadow-sm"
                          }`}
                        >
                          {isAI ? renderMessageText(msg.text) : msg.text}
                        </div>

                        {/* CONFIRMATION CARD */}
                        {isAI && msg.confirmationCard && msg.confirmationCard.status === "pending" && (
                          <div className="w-[85%] mt-2 rounded-2xl bg-card border-2 border-emerald-500/40 p-4 shadow-md space-y-4 text-foreground">
                            <div className="flex items-center justify-between border-b border-border/20 pb-2">
                              <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider flex items-center gap-1">
                                <Sparkle className="h-3 w-3 text-emerald-500 animate-spin" /> Confirm AI Extraction
                              </span>
                              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full ${
                                msg.confirmationCard.type === "EXPENSE" || msg.confirmationCard.type === "DEBT_LENT"
                                  ? "bg-rose-500/20 text-rose-600 dark:text-rose-400" 
                                  : msg.confirmationCard.type === "TRANSFER"
                                  ? "bg-blue-500/20 text-blue-400"
                                  : "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                              }`}>
                                {msg.confirmationCard.type === "EXPENSE" && "Expense"}
                                {msg.confirmationCard.type === "INCOME" && "Income"}
                                {msg.confirmationCard.type === "TRANSFER" && "Transfer"}
                                {msg.confirmationCard.type === "DEBT_LENT" && "Lent (Loan)"}
                                {msg.confirmationCard.type === "DEBT_BORROWED" && "Borrowed (Debt)"}
                                {msg.confirmationCard.type === "DEBT_REPAYMENT" && "Repayment"}
                              </span>
                            </div>

                            <div className="space-y-2 text-xs">
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">Description:</span>
                                <span className="font-semibold">{msg.confirmationCard.description}</span>
                              </div>
                              <div className="flex justify-between">
                                <span className="text-muted-foreground">Amount:</span>
                                <span className="font-bold text-emerald-400 font-heading">{formatCurrency(msg.confirmationCard.amount)}</span>
                              </div>
                              {msg.confirmationCard.wallet_guessed ? (
                                <div className="flex items-center justify-between gap-2" data-testid="ai-wallet-guessed">
                                  <span className="text-muted-foreground shrink-0">
                                    {msg.confirmationCard.type === "TRANSFER" ? "From Wallet" : "Wallet"} <span className="text-amber-600 dark:text-amber-400 font-semibold">(guessed)</span>:
                                  </span>
                                  <div className="w-40">
                                    <Select
                                      testId="ai-wallet-select"
                                      value={msg.confirmationCard.wallet}
                                      onValueChange={(name) => setMessages((prev) => prev.map((m) => m.id === msg.id && m.confirmationCard
                                        ? { ...m, confirmationCard: { ...m.confirmationCard, wallet: name } }
                                        : m))}
                                      options={wallets.filter(w => !w.is_hidden).map(w => ({ value: w.name, label: w.name }))}
                                    />
                                  </div>
                                </div>
                              ) : (
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">{msg.confirmationCard.type === "TRANSFER" ? "From Wallet:" : "Wallet:"}</span>
                                  <span className="font-medium text-emerald-400">{msg.confirmationCard.wallet}</span>
                                </div>
                              )}
                              {msg.confirmationCard.type === "TRANSFER" && msg.confirmationCard.to_wallet && (
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">To Wallet:</span>
                                  <span className="font-medium text-blue-400 flex items-center gap-1">
                                    <ArrowLeftRight className="h-3 w-3" />
                                    {msg.confirmationCard.to_wallet}
                                  </span>
                                </div>
                              )}
                              {msg.confirmationCard.partner && (
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">{msg.confirmationCard.paid_on_behalf ? "Paid by:" : "Partner:"}</span>
                                  <span className="font-semibold text-amber-500">{msg.confirmationCard.partner}</span>
                                </div>
                              )}
                              {msg.confirmationCard.type === "DEBT_REPAYMENT" && msg.confirmationCard.repayment_plan && (
                                <div className="space-y-1 border-t border-dashed border-border/20 pt-1.5" data-testid="repayment-plan">
                                  <span className="text-muted-foreground block">
                                    {msg.confirmationCard.repayment_direction === "THEY_PAY_ME" ? "Money in, applied to:" : "Money out, applied to:"}
                                  </span>
                                  {msg.confirmationCard.repayment_plan.map((part) => (
                                    <div key={part.debt_id} className="flex justify-between gap-2 text-[11px]">
                                      <span className="text-foreground/80 truncate">{part.label}</span>
                                      <span className="font-semibold text-emerald-400 shrink-0">{formatCurrency(part.amount)}</span>
                                    </div>
                                  ))}
                                </div>
                              )}
                              {msg.confirmationCard.repayment_error && (
                                <div className="text-[11px] text-rose-400 font-semibold border-t border-dashed border-border/20 pt-1.5" data-testid="repayment-error">
                                  {msg.confirmationCard.repayment_error}
                                </div>
                              )}
                              {msg.confirmationCard.type === "EXPENSE" && msg.confirmationCard.paid_on_behalf && msg.confirmationCard.partner && (
                                <div className="flex items-center justify-between gap-2 rounded-xl bg-amber-500/10 border border-amber-500/20 px-2 py-1.5 text-[11px]" data-testid="paid-on-behalf-line">
                                  <span className="text-amber-300">
                                    + Borrowed {formatCurrency(msg.confirmationCard.amount)} from {msg.confirmationCard.partner} (they paid). Wallet balance won&apos;t change.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => dropPaidOnBehalf(msg.id)}
                                    className="text-muted-foreground hover:text-foreground shrink-0 cursor-pointer"
                                    title="Remove this line (record as a normal expense)"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              )}
                              {msg.confirmationCard.category && (
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">Category:</span>
                                  <span className="font-medium">{msg.confirmationCard.category}</span>
                                </div>
                              )}
                              {msg.confirmationCard.due_date && (
                                <div className="flex justify-between">
                                  <span className="text-muted-foreground">Due Date:</span>
                                  <span className="font-semibold text-yellow-500">{new Date(msg.confirmationCard.due_date).toLocaleDateString()}</span>
                                </div>
                              )}
                              {msg.confirmationCard.note && (
                                <div className="flex justify-between border-t border-dashed border-border/20 pt-1.5 mt-1.5">
                                  <span className="text-muted-foreground">Note:</span>
                                  <span className="font-medium italic text-foreground/80">"{msg.confirmationCard.note}"</span>
                                </div>
                              )}
                            </div>

                            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-border/20">
                              <button
                                onClick={() => handleConfirmCard(msg.id, "cancel")}
                                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-card border border-border/20 hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer text-[11px] font-semibold"
                              >
                                <X className="h-3.5 w-3.5" /> Cancel
                              </button>
                              <button
                                onClick={() => handleConfirmCard(msg.id, "save")}
                                disabled={submitting || !!msg.confirmationCard.repayment_error}
                                className="flex items-center justify-center gap-1.5 py-2 rounded-xl bg-emerald-500 text-slate-950 font-bold hover:bg-emerald-400 transition-all cursor-pointer text-[11px] disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                <Check className="h-3.5 w-3.5" /> Save
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* AI Typing Indicator */}
                  {isTyping && (
                    <div className="flex flex-col items-start space-y-1">
                      <span className="text-[8px] text-muted-foreground font-medium px-2">Analyzing...</span>
                      <div className="bg-card border border-border py-2.5 px-4 rounded-2xl rounded-tl-sm text-xs flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce" />
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:0.2s]" />
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground animate-bounce [animation-delay:0.4s]" />
                      </div>
                    </div>
                  )}

                  <div ref={chatBottomRef} />
                </div>

                {/* Chat Input Box */}
                <div className="border-t border-border pt-3 flex gap-2 items-center bg-background sticky bottom-0 z-20">
                  <input
                    type="text"
                    placeholder="Type a transaction... (e.g. coffee 55k momo for client meeting)"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
                    className="flex-1 bg-card border border-border rounded-2xl py-3 px-4 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-emerald-500/40"
                  />
                  <button
                    onClick={handleSendMessage}
                    className="h-10 w-10 shrink-0 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 flex items-center justify-center transition-all shadow-md shadow-emerald-500/10 cursor-pointer"
                  >
                    <Send className="h-4 w-4 stroke-[2.5]" />
                  </button>
                </div>

              </div>
            )}
          </>
        )}
      </div>

      {/* --- 3. INTERACTIVE TRANSACTION MODAL FORM (CREATE / EDIT) --- */}
      {isFormOpen && (
        <Portal>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
            <form 
              onSubmit={handleSaveForm}
              className="w-full max-w-md bg-card border border-border rounded-3xl p-6 space-y-4 shadow-xl animate-scale-up text-foreground font-sans"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <h3 className="text-sm font-bold font-heading">
                  {editingTx ? "Edit Transaction" : "Add Transaction"}
                </h3>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="h-8 w-8 rounded-full bg-accent border border-border text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Amount & Type Grid */}
              <div className="grid grid-cols-2 gap-4">
                {/* Type Select */}
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Type</label>
                  <Select
                    testId="tx-type"
                    value={formType}
                    onValueChange={(val) => {
                      setValue("type", val);
                      if (val === "DEBT_LENT" || val === "DEBT_BORROWED" || val === "DEBT_REPAYMENT") {
                        setValue("categoryId", "");
                      } else {
                        setValue("partnerId", "");
                        setValue("newPartnerName", "");
                        setValue("dueDate", "");
                      }
                      trigger();
                    }}
                    options={[
                      { value: "EXPENSE", label: "Expense" },
                      { value: "INCOME", label: "Income" },
                      { value: "TRANSFER", label: "Transfer" },
                      { value: "DEBT_LENT", label: "Lent" },
                      { value: "DEBT_BORROWED", label: "Borrowed" },
                      { value: "DEBT_REPAYMENT", label: "Repayment" }
                    ]}
                  />
                </div>

                {/* Amount Input */}
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Amount (VND)</label>
                  <MoneyInput
                    id="tx-amount"
                    value={formAmount}
                    onChange={(raw) => {
                      setValue("amount", raw);
                      trigger("amount");
                    }}
                    placeholder="e.g. 1.000.000"
                  />
                  {formErrors.amount && <span className="text-[10px] text-rose-500 block mt-0.5 leading-normal">{formErrors.amount.message}</span>}
                </div>
              </div>

              {/* Description Input */}
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Description / Title</label>
                <input
                  type="text"
                  {...register("description")}
                  placeholder="e.g. Starbucks, Salary, Lent to Huy"
                  className="w-full bg-background border border-border rounded-xl py-2 px-3 text-xs text-foreground placeholder-muted-foreground focus:outline-none focus:border-emerald-500/40 font-semibold"
                />
                {formErrors.description && <span className="text-[10px] text-rose-500 block mt-0.5">{formErrors.description.message}</span>}
              </div>

              {/* Wallet select (From Wallet if TRANSFER) */}
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">
                  {formType === "TRANSFER" ? "From Wallet" : "Account/Wallet"}
                </label>
                <Select
                  testId="tx-wallet"
                  value={formWalletId}
                  onValueChange={(val) => {
                    setValue("walletId", val);
                    trigger("walletId");
                  }}
                  options={wallets.filter(w => !w.is_hidden).map(w => ({
                    value: w.id,
                    label: w.is_balance_masked ? `${w.name} (•••••• VND)` : `${w.name} (${w.balance.toLocaleString()} VND)`
                  }))}
                />
                {formErrors.walletId && <span className="text-[10px] text-rose-500 block mt-0.5">{formErrors.walletId.message}</span>}
              </div>

              {/* Destination Wallet select (Only for TRANSFER) */}
              {formType === "TRANSFER" && (
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">To Wallet</label>
                  <Select
                    testId="tx-to-wallet"
                    value={formToWalletId}
                    onValueChange={(val) => {
                      setValue("toWalletId", val);
                      trigger("toWalletId");
                    }}
                    options={wallets.filter(w => !w.is_hidden).map(w => ({
                      value: w.id,
                      label: w.is_balance_masked ? `${w.name} (•••••• VND)` : `${w.name} (${w.balance.toLocaleString()} VND)`
                    }))}
                  />
                  {formErrors.toWalletId && <span className="text-[10px] text-rose-500 block mt-0.5">{formErrors.toWalletId.message}</span>}
                </div>
              )}

              {/* Category selector for expense/income */}
              {(formType === "EXPENSE" || formType === "INCOME") && (
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Category</label>
                  <Select
                    value={formCategoryId}
                    onValueChange={(val) => {
                      setValue("categoryId", val);
                      trigger("categoryId");
                    }}
                    options={categories.map(c => ({
                      value: c.id,
                      label: c.name,
                      icon: getCategoryIconComponent(c.icon)
                    }))}
                  />
                  {formErrors.categoryId && <span className="text-[10px] text-rose-500 block mt-0.5">{formErrors.categoryId.message}</span>}
                </div>
              )}

              {/* Partner selection for loans/debts */}
              {(isDebt || isRepayment) && (
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Debt Partner</label>
                  <Select
                    testId="tx-partner"
                    value={formPartnerId}
                    placeholder="Select Partner"
                    onValueChange={(val) => {
                      setValue("partnerId", val);
                      if (val !== "NEW") {
                        setValue("newPartnerName", "");
                      }
                      trigger("partnerId");
                    }}
                    options={[
                      ...debtPartners.map((dp) => ({ value: dp.id, label: dp.name })),
                      ...(!isRepayment ? [{ value: "NEW", label: "+ Add New Partner..." }] : []),
                    ]}
                  />
                  {formErrors.partnerId && <span className="text-[10px] text-rose-500 block mt-0.5">{formErrors.partnerId.message}</span>}
                </div>
              )}

              {/* Which debt this repayment is for (spec debts.md). Default: the oldest unpaid one. */}
              {isRepayment && formPartnerId && formPartnerId !== "NEW" && (
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Debt to repay</label>
                  {formOpenDebts.length > 0 ? (
                    <Select
                      testId="repay-debt-select"
                      value={formRepayDebtId}
                      disabled={!!editingTx}
                      onValueChange={(val) => {
                        setValue("repayDebtId", val);
                        trigger("repayDebtId");
                      }}
                      options={formOpenDebts.map((d) => ({
                        value: d.id,
                        label: `${d.type === "DEBT_LENT" ? "They owe you" : "You owe"} ${formatCurrency(d.remaining)} of ${formatCurrency(d.principal)} · ${debtLabel(d.id)}`,
                      }))}
                    />
                  ) : (
                    <p className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold">No unpaid debts with this contact.</p>
                  )}
                  {formErrors.repayDebtId && <span className="text-[10px] text-rose-500 block mt-0.5">{formErrors.repayDebtId.message}</span>}
                  {repayPreview && repayPreview.length > 0 && (repayPreview.length > 1 || repayPreview[0].debt_id !== formRepayDebtId ||
                    repayPreview[0].amount > (formOpenDebts.find(d => d.id === formRepayDebtId)?.remaining ?? Infinity)) && (
                    <div className="mt-1 rounded-xl bg-accent/50 border border-border p-2 text-[10px] space-y-0.5" data-testid="repay-preview">
                      <span className="font-bold text-muted-foreground block">This payment will be applied as:</span>
                      {repayPreview.map((part) => {
                        const d = formOpenDebts.find(x => x.id === part.debt_id);
                        const over = d ? Math.max(0, part.amount - d.remaining) : 0;
                        return (
                          <div key={part.debt_id} className="flex justify-between gap-2">
                            <span className="truncate">{debtLabel(part.debt_id)}</span>
                            <span className="font-semibold shrink-0">
                              {formatCurrency(part.amount)}{over > 0 ? ` (overpaid ${formatCurrency(over)})` : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Add New Partner input */}
              {isDebt && formPartnerId === "NEW" && (
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">New Partner Name</label>
                  <input
                    type="text"
                    {...register("newPartnerName")}
                    placeholder="e.g. Anh Huy"
                    className="w-full bg-background border border-border rounded-xl py-2 px-3 text-xs text-foreground focus:outline-none focus:border-emerald-500/40 font-semibold"
                  />
                  {formErrors.newPartnerName && <span className="text-[10px] text-rose-500 block mt-0.5">{formErrors.newPartnerName.message}</span>}
                </div>
              )}

              {/* Due Date picker for debts */}
              {isDebt && (
                <div className="space-y-1">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Due Date (Optional)</label>
                  <input
                    type="date"
                    {...register("dueDate")}
                    className="w-full bg-background border border-border rounded-xl p-2 px-3 text-xs text-foreground focus:outline-none focus:border-emerald-500/40 font-semibold"
                  />
                </div>
              )}

              {/* Note Input */}
              <div className="space-y-1">
                <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Note / Ghi chú (Optional)</label>
                <textarea
                  {...register("note")}
                  placeholder="Additional memo..."
                  className="w-full bg-background border border-border rounded-xl py-2 px-3 text-xs text-foreground focus:outline-none focus:border-emerald-500/40 font-semibold h-16 resize-none"
                />
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-3 border-t border-border">
                {editingTx && (
                  <button
                    type="button"
                    onClick={() => handleDeleteTx(editingTx.id)}
                    className="px-3.5 py-2.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/20 text-rose-500 transition-colors cursor-pointer text-xs flex items-center justify-center"
                    title="Delete Transaction"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="flex-1 py-2.5 rounded-xl bg-accent border border-border text-muted-foreground hover:text-foreground font-semibold transition-colors cursor-pointer text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  data-testid="tx-save"
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold transition-all disabled:opacity-50 cursor-pointer text-xs flex items-center justify-center"
                >
                  {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save"}
                </button>
              </div>
            </form>
          </div>
        </Portal>
      )}

      {/* --- Q39: BANK ALREADY RECORDED THIS (above the form modal) --- */}
      {twinConfirm && (
        <Portal>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 animate-fade-in" role="alertdialog" aria-labelledby="twin-title">
            <div className="w-full max-w-sm bg-card border-2 border-sky-500/50 rounded-3xl p-6 space-y-4 shadow-xl animate-scale-up text-foreground font-sans" data-testid="twin-confirm">
              <h3 id="twin-title" className="text-sm font-bold font-heading text-sky-600 dark:text-sky-400 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" /> {twinConfirm.late ? "The bank recorded this at the same time" : "The bank already recorded this"}
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Bank sync saved <span className="font-bold text-foreground">{formatCurrency(Number(twinConfirm.twin.amount))}</span>
                {twinConfirm.walletName && <> in <span className="font-bold text-foreground">{twinConfirm.walletName}</span></>}
                {" "}at {new Date(twinConfirm.twin.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                {twinConfirm.twin.description && <> (&ldquo;{twinConfirm.twin.description}&rdquo;)</>}.
                <br />Is it the same purchase?
              </p>
              <div className="flex flex-col gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  autoFocus
                  data-testid="twin-update"
                  onClick={async () => { const next = twinConfirm.onUpdate; setTwinConfirm(null); await next(); }}
                  className="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold transition-colors cursor-pointer text-xs"
                >
                  {twinConfirm.late ? "Same one: remove my entry, keep the bank's" : "Same one: update the bank entry"}
                </button>
                <button
                  type="button"
                  data-testid="twin-new"
                  onClick={async () => { const next = twinConfirm.onNew; setTwinConfirm(null); await next(); }}
                  className="w-full py-2 rounded-xl bg-accent border border-border text-foreground font-semibold transition-colors cursor-pointer text-xs"
                >
                  {twinConfirm.late ? "Different purchase: keep both" : "Different purchase: save as new"}
                </button>
                <button
                  type="button"
                  onClick={() => setTwinConfirm(null)}
                  className="w-full py-1.5 text-muted-foreground hover:text-foreground text-xs cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* --- LARGE TRANSACTION CONFIRMATION (above the form modal) --- */}
      {largeConfirm && (
        <Portal>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 animate-fade-in" role="alertdialog" aria-labelledby="large-tx-title">
            <div className="w-full max-w-sm bg-card border-2 border-amber-500/50 rounded-3xl p-6 space-y-4 shadow-xl animate-scale-up text-foreground font-sans" data-testid="large-tx-confirm">
              <h3 id="large-tx-title" className="text-sm font-bold font-heading text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" /> Large transaction
              </h3>
              <p className="text-2xl font-extrabold font-heading text-center break-all">{formatCurrency(largeConfirm.amount)}</p>
              <p className="text-xs leading-relaxed text-muted-foreground text-center">
                {largeConfirmQuestion(largeConfirm.type, largeConfirm.walletName)}
                <br />Please check the amount and the number of zeros.
              </p>
              <div className="flex gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  autoFocus
                  onClick={() => setLargeConfirm(null)}
                  className="flex-1 py-2 rounded-xl bg-accent border border-border text-foreground font-semibold transition-colors cursor-pointer text-xs"
                >
                  No, go back
                </button>
                <button
                  type="button"
                  data-testid="large-tx-yes"
                  onClick={async () => {
                    const next = largeConfirm.onConfirm;
                    setLargeConfirm(null);
                    await next();
                  }}
                  className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-colors cursor-pointer text-xs"
                >
                  Yes, it&apos;s real
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* --- 4. NEW PARTNER CONFIRMATION DIALOG MODAL --- */}
      {partnerConfirmData && (
        <Portal>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
            <div className="w-full max-w-sm bg-card border border-border rounded-3xl p-6 space-y-4 shadow-xl animate-scale-up text-foreground font-sans">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <h3 className="text-sm font-bold font-heading text-amber-500 flex items-center gap-1.5">
                  <UserCheck className="h-4 w-4" /> Create Contact?
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    partnerConfirmData.onCancel();
                    setPartnerConfirmData(null);
                  }}
                  className="h-8 w-8 rounded-full bg-accent border border-border text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="text-xs leading-relaxed text-muted-foreground">
                Do you want to create a new debt contact for <strong className="text-foreground">"{partnerConfirmData.partnerName}"</strong>?
              </p>

              <div className="flex gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => {
                    partnerConfirmData.onCancel();
                    setPartnerConfirmData(null);
                  }}
                  className="flex-1 py-2 rounded-xl bg-accent border border-border text-muted-foreground hover:text-foreground font-semibold transition-colors cursor-pointer text-xs text-center"
                >
                  No, Cancel
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const onConfirmCb = partnerConfirmData.onConfirm;
                    setPartnerConfirmData(null);
                    await onConfirmCb();
                  }}
                  className="flex-1 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white hover:from-emerald-400 hover:to-teal-500 font-bold transition-all cursor-pointer text-xs text-center"
                >
                  Yes, Create
                </button>
              </div>
            </div>
          </div>
        </Portal>
      )}

      {/* --- 5. PAST CHATS HISTORY DIALOG MODAL --- */}
      {historyOpen && (
        <Portal>
          <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-fade-in">
            <div className="w-full max-w-2xl bg-card border border-border rounded-3xl p-6 max-h-[85%] overflow-y-auto space-y-4 shadow-xl animate-scale-up text-foreground font-sans">
              
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <div className="flex items-center gap-2">
                  <History className="h-4 w-4 text-emerald-500" />
                  <h3 className="text-sm font-bold font-heading">AI Chat logs history</h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setHistoryOpen(false);
                    setHistoryMessages([]);
                  }}
                  className="h-8 w-8 rounded-full bg-accent border border-border text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Granular Date Filters */}
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end justify-between p-4 rounded-2xl bg-background border border-border">
                <div className="space-y-1 min-w-[120px]">
                  <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Filter Mode</label>
                  <Select
                    value={historyFilterMode}
                    onValueChange={(val) => setHistoryFilterMode(val as any)}
                    options={[
                      { value: "day", label: "Day" },
                      { value: "week", label: "Week" },
                      { value: "month", label: "Month" },
                      { value: "year", label: "Year" },
                      { value: "all", label: "All Logs" }
                    ]}
                  />
                </div>

                {historyFilterMode === "day" && (
                  <div className="flex-1 space-y-1">
                    <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Select Day</label>
                    <input
                      type="date"
                      value={selectedHistoryDay}
                      onChange={(e) => setSelectedHistoryDay(e.target.value)}
                      className="w-full bg-card border border-border rounded-xl p-2 px-3 text-xs text-foreground focus:outline-none focus:border-emerald-500/40 font-semibold h-[38px]"
                    />
                  </div>
                )}

                {historyFilterMode === "week" && (
                  <div className="flex-1 space-y-1">
                    <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Select Week</label>
                    <input
                      type="week"
                      value={selectedHistoryWeek}
                      onChange={(e) => setSelectedHistoryWeek(e.target.value)}
                      className="w-full bg-card border border-border rounded-xl p-2 px-3 text-xs text-foreground focus:outline-none focus:border-emerald-500/40 font-semibold h-[38px]"
                    />
                  </div>
                )}

                {historyFilterMode === "month" && (
                  <div className="flex-1 space-y-1">
                    <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Select Month</label>
                    <input
                      type="month"
                      value={selectedHistoryMonth}
                      onChange={(e) => setSelectedHistoryMonth(e.target.value)}
                      className="w-full bg-card border border-border rounded-xl p-2 px-3 text-xs text-foreground focus:outline-none focus:border-emerald-500/40 font-semibold h-[38px]"
                    />
                  </div>
                )}

                {historyFilterMode === "year" && (
                  <div className="flex-1 space-y-1">
                    <label className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider block">Select Year</label>
                    <input
                      type="number"
                      min="2000"
                      max="2099"
                      value={selectedHistoryYear}
                      onChange={(e) => setSelectedHistoryYear(Number(e.target.value))}
                      className="w-full bg-card border border-border rounded-xl p-2 px-3 text-xs text-foreground focus:outline-none focus:border-emerald-500/40 font-semibold h-[38px]"
                    />
                  </div>
                )}

                {historyFilterMode === "all" && (
                  <div className="flex-1 text-center py-2 text-xs text-muted-foreground font-semibold">
                    Displaying all chats logs history (no date boundary filter)
                  </div>
                )}
              </div>

              {/* Message log items */}
              <div className="space-y-4 bg-background border border-border p-4 rounded-2xl min-h-[250px] max-h-96 overflow-y-auto">
                {historyLoading ? (
                  <div className="flex flex-col items-center justify-center h-48 text-xs text-muted-foreground">
                    <Loader2 className="h-5 w-5 animate-spin text-emerald-500 mb-2" />
                    <span>Fetching chat history...</span>
                  </div>
                ) : historyMessages.length > 0 ? (
                  historyMessages.map((msg) => {
                    const isAI = msg.sender === "ai";
                    return (
                      <div 
                        key={msg.id} 
                        className={`flex flex-col ${isAI ? "items-start" : "items-end"} space-y-1`}
                      >
                        <span className="text-[8px] text-muted-foreground font-semibold px-1">{msg.time}</span>
                        <div 
                          className={`max-w-[85%] p-3 rounded-xl text-xs ${
                            isAI 
                              ? "bg-card border border-border text-foreground rounded-tl-none" 
                              : "bg-emerald-500 text-slate-950 font-semibold rounded-tr-none"
                          }`}
                        >
                          {isAI ? renderMessageText(msg.text) : msg.text}
                        </div>

                        {/* Confirmation Card (Read-only status in history) */}
                        {isAI && msg.confirmationCard && (
                          <div className="w-[85%] mt-1 rounded-xl bg-gradient-to-b from-slate-900 to-slate-950 border border-border p-3 space-y-2 text-white text-[11px]">
                            <div className="flex justify-between border-b border-border/10 pb-1">
                              <span className="font-bold text-emerald-600 dark:text-emerald-400 uppercase text-[9px]">{msg.confirmationCard.type}</span>
                              <span className={`text-[8px] font-bold px-1.5 py-0.5 rounded ${
                                msg.confirmationCard.status === "saved" 
                                  ? "bg-emerald-500/20 text-emerald-400" 
                                  : msg.confirmationCard.status === "cancelled"
                                  ? "bg-rose-500/20 text-rose-600 dark:text-rose-400"
                                  : "bg-yellow-500/20 text-yellow-600 dark:text-yellow-400"
                              }`}>
                                {msg.confirmationCard.status.toUpperCase()}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                              <span>Description: {msg.confirmationCard.description}</span>
                              <span>Amount: {formatCurrency(msg.confirmationCard.amount)}</span>
                              <span>{msg.confirmationCard.type === "TRANSFER" ? "From:" : "Wallet:"} {msg.confirmationCard.wallet}</span>
                              {msg.confirmationCard.type === "TRANSFER" && msg.confirmationCard.to_wallet && (
                                <span className="text-blue-400">To: {msg.confirmationCard.to_wallet}</span>
                              )}
                              {msg.confirmationCard.category && <span>Category: {msg.confirmationCard.category}</span>}
                              {msg.confirmationCard.partner && <span>Partner: {msg.confirmationCard.partner}</span>}
                              {msg.confirmationCard.due_date && <span>Due: {new Date(msg.confirmationCard.due_date).toLocaleDateString()}</span>}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="flex items-center justify-center h-48 text-xs text-muted-foreground">
                    No chat conversations found in this period.
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-border flex justify-end">
                <button
                  onClick={() => {
                    setHistoryOpen(false);
                    setHistoryMessages([]);
                  }}
                  className="px-4 py-2 rounded-xl bg-accent text-xs font-semibold cursor-pointer"
                >
                  Close History
                </button>
              </div>

            </div>
          </div>
        </Portal>
      )}

    </div>
  );
}
