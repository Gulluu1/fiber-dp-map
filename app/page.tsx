"use client";

import { useEffect } from "react";
import { useAuth } from "@/app/providers/AuthProvider";
import { useRouter } from "next/navigation";

export default function Home() {
  const { role, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && role) {
      router.push("/dashboard");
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
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950 px-6 py-16">
        <div className="w-full max-w-lg rounded-2xl border border-slate-800 bg-slate-900 px-8 py-12 text-center shadow-2xl shadow-black/20 sm:px-12">
          <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Fiber DP Map - Balaji Telecom
          </h1>
          <p className="mt-4 text-slate-400">Please log in to access the dashboard</p>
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