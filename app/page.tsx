"use client";

import { useEffect } from "react";
import { useAuth } from "@/app/providers/AuthProvider";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function Home() {
  const { role, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      if (role) {
        router.push("/dashboard");
      } else {
        // Auto-redirect to login if not authenticated
        router.push("/login");
      }
    }
  }, [isLoading, role, router]);

  if (isLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-16">
        <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 px-8 py-12 text-center shadow-2xl shadow-black/20 sm:px-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
        </div>
      </main>
    );
  }

  if (!role) {
    // This renders briefly before redirect, but provides a fallback button
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-16">
        <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 px-8 py-12 text-center shadow-2xl shadow-black/20 sm:px-12">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Fiber DP Map - Balaji Telecom
          </h1>
          <p className="mt-4 text-slate-400">Please log in to access the dashboard</p>
          <Link
            href="/login"
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-8 py-3 text-base font-semibold text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" />
              <polyline points="10 17 15 12 10 7" />
              <line x1="15" y1="12" x2="3" y2="12" />
            </svg>
            Login
          </Link>
        </div>
      </main>
    );
  }

  // Redirecting to dashboard...
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-16">
      <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 px-8 py-12 text-center shadow-2xl shadow-black/20 sm:px-12">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto"></div>
        <p className="mt-4 text-slate-400">Redirecting to dashboard...</p>
      </div>
    </main>
  );
}