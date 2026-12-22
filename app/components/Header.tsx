"use client";

import { useAuth } from "@/app/providers/AuthProvider";
import { ThemeSwitch } from "@/app/providers/ThemeProvider";
import { Logo } from "@/app/components/Logo";
import Link from "next/link";

export function Header() {
  const { role, logout, isLoading } = useAuth();

  if (isLoading || !role) {
    return null;
  }

  return (
    <>
    <header className="fixed top-0 left-0 right-0 z-[950] h-16 border-b border-emerald-900/10 bg-white/70 backdrop-blur-md dark:border-white/10 dark:bg-emerald-950/80">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-full">
        <div className="flex h-full items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2 text-emerald-900 dark:text-emerald-50"
          >
            <span className="animate-logo-pop inline-flex">
              <Logo size={38} />
            </span>
            <span className="leading-tight">
              <span className="block text-base sm:text-lg font-extrabold tracking-tight whitespace-nowrap">
                Balaji Telecom
              </span>
              <span className="block text-[11px] font-medium opacity-60">
                Fiber Map
              </span>
            </span>
          </Link>

          <div className="flex items-center gap-3">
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
              className="rounded-full px-2.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap text-emerald-900 transition hover:bg-emerald-900/10 dark:text-emerald-50 dark:hover:bg-white/10"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    </header>
      <nav className="fixed bottom-0 left-0 right-0 z-[950] flex justify-around border-t border-emerald-900/10 bg-white/95 px-2 pb-3 pt-2 text-[13px] font-bold text-emerald-900 shadow-[0_-6px_24px_rgba(0,0,0,0.12)] backdrop-blur-md dark:border-white/10 dark:bg-emerald-950/95 dark:text-emerald-50 md:hidden">
        <Link href="/dashboard" className="flex flex-col items-center gap-1 px-3"><span className="text-2xl leading-none">▦</span>Dashboard</Link>
        <Link href="/map" className="flex flex-col items-center gap-1 px-3"><span className="text-2xl leading-none">◎</span>Map</Link>
        <Link href="/cables" className="flex flex-col items-center gap-1 px-3"><span className="text-2xl leading-none">〰</span>Cables</Link>
        <Link href="/dps" className="flex flex-col items-center gap-1 px-3"><span className="text-2xl leading-none">●</span>DPs</Link>
      </nav>
    </>
  );
}
