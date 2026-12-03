"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { useRouter } from "next/navigation";

type Role = "owner" | "engineer" | null;

interface AuthContextType {
  role: Role;
  login: (password: string) => Promise<boolean>;
  logout: () => void;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Passwords will be set via environment variables
const OWNER_PASSWORD = process.env.NEXT_PUBLIC_OWNER_PASSWORD || "";
const ENGINEER_PASSWORD = process.env.NEXT_PUBLIC_ENGINEER_PASSWORD || "";
const USERNAME = "Balajitelecom";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    // Check for saved role in localStorage
    const savedRole = localStorage.getItem("userRole") as Role;
    if (savedRole) {
      setRole(savedRole);
    }
    setIsLoading(false);
  }, []);

  const login = async (password: string): Promise<boolean> => {
    if (password === OWNER_PASSWORD) {
      setRole("owner");
      localStorage.setItem("userRole", "owner");
      return true;
    }
    if (password === ENGINEER_PASSWORD) {
      setRole("engineer");
      localStorage.setItem("userRole", "engineer");
      return true;
    }
    return false;
  };

  const logout = () => {
    setRole(null);
    localStorage.removeItem("userRole");
    router.push("/login");
    router.refresh();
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