"use client";

import React, { createContext, useContext, useEffect, useState, useRef } from "react";
import { User } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { useRouter, usePathname } from "next/navigation";
import { safeRedirectPath } from "@/lib/auth-token";

/** Đang ở /login mà đã có phiên: về trang người dùng định vào (tham số ?redirect=), mặc định Dashboard. */
const afterLoginPath = () => safeRedirectPath(new URLSearchParams(window.location.search).get("redirect"));

interface AuthContextType {
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  loading: true,
  signOut: async () => {},
});

export const useAuth = () => useContext(AuthContext);

export default function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);

  // Keep the ref updated with the latest pathname to avoid stale closure issues in event listeners
  useEffect(() => {
    pathnameRef.current = pathname;
  }, [pathname]);

  useEffect(() => {
    // 1. Get initial session
    const getInitialSession = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session) {
          setUser(prev => (prev?.id === session.user.id ? prev : session.user));
          // Set access token cookie
          document.cookie = `sb-access-token=${session.access_token}; path=/; max-age=604800; SameSite=Lax; Secure`;
          // M4: proxy đưa về /login khi access token hết hạn; getSession đã tự làm mới phiên nên quay lại trang cũ luôn.
          if (pathnameRef.current === "/login") router.replace(afterLoginPath());
        } else {
          setUser(null);
          // Clear cookie
          document.cookie = "sb-access-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax; Secure";
        }
      } catch (error) {
        console.error("Error fetching initial session:", error);
      } finally {
        setLoading(false);
      }
    };

    getInitialSession();

    // 2. Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      // TOKEN_REFRESHED and other non-critical events should NOT trigger redirects
      // Only update user state and redirect on true sign-in/sign-out events
      if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
        if (session) {
          // BUG-021: Supabase phát SIGNED_IN mỗi lần tab hiện lại, kèm object user mới. Giữ object cũ nếu vẫn là người đó,
          // để các trang (useEffect phụ thuộc user) không tải lại và không đặt lại form đang nhập.
          setUser(prev => (prev?.id === session.user.id ? prev : session.user));
          document.cookie = `sb-access-token=${session.access_token}; path=/; max-age=604800; SameSite=Lax; Secure`;
        }
        setLoading(false);
        // Only redirect on explicit SIGNED_IN (not INITIAL_SESSION to avoid loop)
        if (event === "SIGNED_IN") {
          if (pathnameRef.current === "/login" || pathnameRef.current === "/") {
            router.push(pathnameRef.current === "/login" ? afterLoginPath() : "/dashboard");
          }
        }
      } else if (event === "SIGNED_OUT") {
        setUser(null);
        document.cookie = "sb-access-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax; Secure";
        setLoading(false);
        if (pathnameRef.current !== "/login" && pathnameRef.current !== "/") {
          router.push("/login");
        }
      } else if (event === "TOKEN_REFRESHED") {
        // Just update the cookie silently — no redirect, no state reset
        if (session) {
          document.cookie = `sb-access-token=${session.access_token}; path=/; max-age=604800; SameSite=Lax; Secure`;
        }
      }
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [router]);

  const signOut = async () => {
    setLoading(true);
    try {
      await supabase.auth.signOut();
      document.cookie = "sb-access-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax; Secure";
      setUser(null);
    } catch (error) {
      console.error("Error signing out:", error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
