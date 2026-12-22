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

type Role = "owner" | "engineer" | null;

interface AuthContextType {
  role: Role;
  login: (password: string, captcha: string, captchaToken: string) => Promise<boolean>;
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
    router.push("/login");
    router.refresh();
  };

  useEffect(() => {
    // Sirf is tab/session ka login; browser band karke kholo to phir login
    const savedRole = sessionStorage.getItem("userRole") as Role;
    localStorage.removeItem("userRole");
    if (savedRole) {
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

  const login = async (password: string, captcha: string, captchaToken: string): Promise<boolean> => {
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: USERNAME, password, captcha, captchaToken }),
      });

      const data = await res.json();
      if (!res.ok) {
        return false;
      }

      setRole(data.role);
      sessionStorage.setItem("userRole", data.role);
      lastActivityRef.current = Date.now();
      return true;
    } catch {
      return false;
    }
  };

  return (
    <AuthContext.Provider value={{ role, login, logout, isLoading }}>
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
