"use client";

import { useAuth } from "@/app/providers/AuthProvider";
import Link from "next/link";

export function Header() {
  const { role, logout, isLoading } = useAuth();

  if (isLoading || !role) {
    return null;
  }

  return (
    <header className="border-b border-slate-800 bg-slate-900/95 backdrop-blur-sm fixed top-0 left-0 right-0 z-50 h-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-full">
        <div className="flex h-full items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-xl font-bold text-white">
              Fiber DP Map
            </Link>
            <span className="hidden sm:block text-slate-500">|</span>
            <span className="text-sm font-medium text-slate-300">Balaji Telecom</span>
          </div>

          <div className="flex items-center gap-4">
            {/* Navigation Links */}
            <nav className="hidden md:flex items-center gap-6">
              <Link
                href="/dashboard"
                className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
              >
                Dashboard
              </Link>
              <Link
                href="/map"
                className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
              >
                Map
              </Link>
              <Link
                href="/cables"
                className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
              >
                Cables
              </Link>
              <Link
                href="/dps"
                className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
              >
                DPs
              </Link>
            </nav>

            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                role === "owner"
                  ? "bg-amber-500/20 text-amber-400 border border-amber-500/30"
                  : "bg-blue-500/20 text-blue-400 border border-blue-500/30"
              }`}
            >
              {role === "owner" ? "Owner" : "Engineer"}
            </span>

            <button
              onClick={logout}
              className="rounded-lg px-4 py-2 text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}