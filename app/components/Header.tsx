"use client";

import { useAuth } from "@/app/providers/AuthProvider";
import { ThemeSwitch } from "@/app/providers/ThemeProvider";
import { Logo } from "@/app/components/Logo";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Header() {
  const { role, logout, isLoading } = useAuth();
  const pathname = usePathname();

  if (isLoading || !role) {
    return null;
  }

  return (
    <>
    <header className="fixed top-0 left-0 right-0 z-[950] h-16 border-b border-emerald-900/10 bg-white/70 backdrop-blur-md dark:border-white/10 dark:bg-emerald-950/80">
      <div className="mx-auto max-w-7xl px-3 sm:px-6 lg:px-8 h-full">
        <div className="flex h-full items-center justify-between gap-2 sm:gap-3">
          <Link
            href="/"
            className="flex min-w-0 items-center gap-1.5 sm:gap-2 text-emerald-900 dark:text-emerald-50"
          >
            <span className="animate-logo-pop inline-flex h-8 w-8 shrink-0 sm:h-[38px] sm:w-[38px] [&>svg]:h-full [&>svg]:w-full">
              <Logo size={38} />
            </span>
            <span className="leading-tight">
              <span className="block text-[15px] sm:text-lg font-extrabold tracking-tight whitespace-nowrap">
                Balaji Telecom
              </span>
              <span className="block text-[10px] sm:text-[11px] font-medium opacity-60">
                Fiber Map
              </span>
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
            <nav className="hidden md:flex items-center gap-5">
              <Link
                href="/dashboard"
                className="text-sm font-semibold text-emerald-900/80 hover:text-emerald-700 dark:text-emerald-100/80 dark:hover:text-white"
              >
                Dashboard
              </Link>
              <Link
                href="/map"
                className="text-sm font-semibold text-emerald-900/80 hover:text-emerald-700 dark:text-emerald-100/80 dark:hover:text-white"
              >
                Map
              </Link>
              <Link
                href="/cables"
                className="text-sm font-semibold text-emerald-900/80 hover:text-emerald-700 dark:text-emerald-100/80 dark:hover:text-white"
              >
                Cables
              </Link>
              <Link
                href="/dps"
                className="text-sm font-semibold text-emerald-900/80 hover:text-emerald-700 dark:text-emerald-100/80 dark:hover:text-white"
              >
                DPs
              </Link>
            </nav>

            <ThemeSwitch />

            <span
              className={`hidden sm:inline-block px-3 py-1 rounded-full text-xs font-bold ${
                role === "owner"
                  ? "bg-orange-500/20 text-orange-700 border border-orange-500/40 dark:text-orange-300"
                  : "bg-emerald-600/15 text-emerald-800 border border-emerald-600/30 dark:text-emerald-200"
              }`}
            >
              {role === "owner" ? "Owner" : "Engineer"}
            </span>

            <button
              onClick={logout}
              className="min-h-11 rounded-full px-2 sm:px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap text-emerald-900 transition hover:bg-emerald-900/10 dark:text-emerald-50 dark:hover:bg-white/10"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    </header>
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-[950] flex border-t border-emerald-900/10 bg-white/95 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 text-[12px] font-bold text-emerald-900 shadow-[0_-6px_24px_rgba(0,0,0,0.12)] backdrop-blur-md dark:border-white/10 dark:bg-emerald-950/95 dark:text-emerald-50 md:hidden"
      >
        {[
          { href: "/dashboard", label: "Dashboard", icon: "▦" },
          { href: "/map", label: "Map", icon: "◎" },
          { href: "/cables", label: "Cables", icon: "〰" },
          { href: "/dps", label: "DPs", icon: "●" },
        ].map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-2xl px-1 leading-none transition-colors ${
                isActive
                  ? "bg-emerald-800 text-white shadow-sm dark:bg-emerald-500 dark:text-emerald-950"
                  : "hover:bg-emerald-900/10 dark:hover:bg-white/10"
              }`}
            >
              <span aria-hidden="true" className="text-[22px] leading-none">{item.icon}</span>
              <span className="whitespace-nowrap">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
