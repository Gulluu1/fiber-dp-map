"use client";

import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import {
  clearDashboardPrefetch,
  startDashboardPrefetch,
} from "@/lib/dashboard-prefetch";
import {
  clearSessionToken,
  hasSessionToken,
  saveSessionToken,
} from "@/lib/auth-fetch";

type Role = "owner" | "engineer" | null;

export type LoginResult =
  | { status: "ok" }
  | { status: "totp"; challengeToken: string }
  | { status: "captcha"; code: string; token: string }
  | { status: "error"; message: string };

interface AuthContextType {
  role: Role;
  login: (
    password: string,
    captcha?: string,
    captchaToken?: string
  ) => Promise<LoginResult>;
  verifyTotp: (challengeToken: string, code: string) => Promise<LoginResult>;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);
const USERNAME = "Balajitelecom";
const IDLE_LIMIT_MS = 5 * 60 * 1000; // 5 minute use na ho to auto logout

export function AuthProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();
  const lastActivityRef = useRef<number>(0);

  const logout = () => {
    setRole(null);
    sessionStorage.removeItem("userRole");
    localStorage.removeItem("userRole");
    clearSessionToken();
    clearDashboardPrefetch();
    // Offline rakhi jaankari bhi saaf — logout ke baad is phone/computer
    // par data na rahe.
    if ("caches" in window) {
      caches.delete("balaji-fiber-map-data-v1").catch(() => {});
    }
    router.push("/login");
    router.refresh();
  };

  useEffect(() => {
    // Sirf is tab/session ka login; browser band karke kholo to phir login
    const savedRole = sessionStorage.getItem("userRole") as Role;
    localStorage.removeItem("userRole");
    // Role ke saath server wala token bhi hona chahiye, warna login nahi.
    if (savedRole && hasSessionToken()) {
      setRole(savedRole);
      lastActivityRef.current = Date.now();
    }
    setIsLoading(false);
  }, []);

  // 5 minute idle = auto logout, login page par
  useEffect(() => {
    if (!role) return;

    const markActivity = () => {
      lastActivityRef.current = Date.now();
    };
    const events = ["mousedown", "keydown", "touchstart", "scroll", "wheel"];
    events.forEach((e) =>
      window.addEventListener(e, markActivity, { passive: true })
    );

    const timer = setInterval(() => {
      if (Date.now() - lastActivityRef.current >= IDLE_LIMIT_MS) {
        logout();
      }
    }, 10000);

    return () => {
      events.forEach((e) => window.removeEventListener(e, markActivity));
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const startSession = (userRole: Role, sessionToken?: string) => {
    if (sessionToken) saveSessionToken(sessionToken);
    setRole(userRole);
    sessionStorage.setItem("userRole", userRole as string);
    lastActivityRef.current = Date.now();
    // Data ab mangao — token mil gaya hai, pehle nahi (bina login data
    // nahi milna chahiye).
    startDashboardPrefetch();
  };

  const login = async (
    password: string,
    captcha?: string,
    captchaToken?: string
  ): Promise<LoginResult> => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: USERNAME, password, captcha, captchaToken }),
      });

      const data = await res.json();
      if (!res.ok) {
        return { status: "error", message: data.error || "Galat password" };
      }
      // Authenticator ON: session abhi nahi, pehle code verify hoga.
      // Password sahi ho gaya hai — code likhte samay dashboard ka data
      // peeche se mangana shuru kar do, login hote hi taiyaar milega.
      if (data.totp_required) {
        return { status: "totp", challengeToken: data.challenge_token };
      }
      // Authenticator OFF: captcha screen
      if (data.captcha_required) {
        return { status: "captcha", code: data.code, token: data.token };
      }
      startSession(data.role, data.session_token);
      return { status: "ok" };
    } catch {
      return { status: "error", message: "Network error. Phir try karo." };
    }
  };

  const verifyTotp = async (
    challengeToken: string,
    code: string
  ): Promise<LoginResult> => {
    try {
      const res = await fetch("/api/auth/totp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge_token: challengeToken, code }),
      });
      const data = await res.json();
      if (!res.ok) {
        clearDashboardPrefetch();
        return { status: "error", message: data.error || "Code galat hai" };
      }
      startSession(data.role, data.session_token);
      return { status: "ok" };
    } catch {
      return { status: "error", message: "Network error. Phir try karo." };
    }
  };

  return (
    <AuthContext.Provider value={{ role, login, verifyTotp, logout, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
