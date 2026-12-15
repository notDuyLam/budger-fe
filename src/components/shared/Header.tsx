"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Bell, User, Sun, Moon, LogOut } from "lucide-react";
import { useAuth } from "@/components/shared/AuthProvider";
import { supabase } from "@/lib/supabase";
import { SYNC_REVIEWED_EVENT } from "@/lib/bank-sync";

export default function Header() {
  const pathname = usePathname();
  const [theme, setTheme] = useState<"light" | "dark">("dark");
  const { user, signOut } = useAuth();
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setShowProfileMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Q40: số đếm trên nút chuông = giao dịch ngân hàng đã ghi chưa xem (đếm theo giao dịch, như thẻ Dashboard: chuyển ví
  // 2 thông báo vẫn là 1) + thông báo chưa đọc được. Tải lại khi đổi trang và khi vừa bấm Done/cập nhật.
  const [syncCount, setSyncCount] = useState(0);
  useEffect(() => {
    if (!user) return;
    const load = async () => {
      const [{ data }, { count }] = await Promise.all([
        supabase.from("raw_notifications").select("transaction_id")
          .in("status", ["created", "matched"]).is("reviewed_at", null).not("transaction_id", "is", null).limit(200),
        supabase.from("raw_notifications").select("id", { count: "exact", head: true }).in("status", ["pending", "unparsed"]),
      ]);
      setSyncCount(new Set((data || []).map((r) => r.transaction_id)).size + (count || 0));
    };
    load();
    window.addEventListener(SYNC_REVIEWED_EVENT, load);
    return () => window.removeEventListener(SYNC_REVIEWED_EVENT, load);
  }, [user, pathname]);

  useEffect(() => {
    // Sync React state with active class on html element
    const isDark = document.documentElement.classList.contains("dark");
    setTheme(isDark ? "dark" : "light");
  }, []);

  const toggleTheme = () => {
    if (document.documentElement.classList.contains("dark")) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
      setTheme("light");
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
      setTheme("dark");
    }
  };

  const getPageTitle = (path: string) => {
    switch (path) {
      case "/dashboard":
        return "Overview";
      case "/transactions":
        return "Transactions & AI";
      case "/debts":
        return "Debt Ledger";
      case "/analytics":
        return "Analytics";
      default:
        return "Budger";
    }
  };

  // Get username from email (e.g. hello@gmail.com -> hello)
  const getUserDisplayName = () => {
    if (!user || !user.email) return "Member";
    return user.email.split("@")[0];
  };

  return (
    <header className="sticky top-0 z-30 w-full bg-background/80 text-foreground backdrop-blur-md border-b border-border px-5 py-4 flex items-center justify-between">
      <div className="flex flex-col">
        <h2 className="text-lg font-bold font-heading tracking-tight leading-tight">
          {getPageTitle(pathname)}
        </h2>
        <span className="text-[10px] text-muted-foreground font-medium">
          Welcome back, <span className="font-semibold text-foreground">{getUserDisplayName()}</span>
        </span>
      </div>
      <div className="flex items-center gap-3">
        {/* Theme Toggle Button */}
        <button 
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="p-2 rounded-xl bg-card border border-border text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-indigo-500" />
          )}
        </button>

        {/* Bank Sync (vào được cả trên mobile, BottomNav đã đủ 5 mục) */}
        <Link
          href="/bank-sync"
          aria-label="Bank Sync"
          className="relative p-2 rounded-xl bg-card border border-border text-muted-foreground hover:text-foreground transition-colors"
        >
          <Bell className="h-4 w-4" />
          {syncCount > 0 && (
            <span data-testid="sync-badge" className="absolute -top-1.5 -right-1.5 min-w-4 h-4 px-1 rounded-full bg-sky-500 text-slate-950 text-[9px] font-bold flex items-center justify-center">
              {syncCount > 99 ? "99+" : syncCount}
            </span>
          )}
        </Link>

        {/* Profile Avatar & Interactive Dropdown Menu */}
        <div className="relative" ref={profileMenuRef}>
          <button
            onClick={() => setShowProfileMenu(!showProfileMenu)}
            className="h-8 w-8 rounded-xl bg-gradient-to-br from-emerald-500/20 to-teal-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-500 dark:text-emerald-400 text-xs font-semibold hover:border-emerald-500 transition-colors cursor-pointer"
            aria-label="User profile menu"
          >
            <User className="h-4 w-4" />
          </button>
          
          {showProfileMenu && user && (
            <div className="absolute right-0 mt-2.5 w-56 bg-card border border-border rounded-2xl shadow-xl p-3 space-y-3 z-50 text-foreground animate-scale-up">
              <div className="border-b border-border pb-2.5">
                <span className="text-[10px] text-muted-foreground uppercase font-bold tracking-wider block">Account Info</span>
                <span className="text-xs font-bold truncate block mt-0.5" title={user.email || ""}>
                  {user.email || "guest@example.com"}
                </span>
                <span className="text-[9px] text-emerald-500 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded-full mt-1.5 inline-block">
                  Verified User
                </span>
              </div>
              <button
                onClick={() => {
                  setShowProfileMenu(false);
                  signOut();
                }}
                className="w-full flex items-center gap-2 py-2 px-3 text-xs font-bold text-rose-500 hover:bg-rose-500/10 rounded-xl transition-colors cursor-pointer text-left"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

