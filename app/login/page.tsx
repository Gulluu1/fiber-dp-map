"use client";

import { useState } from "react";
import { useAuth } from "@/app/providers/AuthProvider";
import { ThemeSwitch } from "@/app/providers/ThemeProvider";
import { Logo } from "@/app/components/Logo";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function LoginPage() {
  const { login, isLoading: authLoading } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    const success = await login(password);
    if (success) {
      router.push("/");
      router.refresh();
    } else {
      setError("Galat password");
    }
    setIsLoading(false);
  };

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6 py-16">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-emerald-700"></div>
      </div>
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden px-6 py-16">
      <div
        aria-hidden
        className="pointer-events-none absolute -left-16 top-1/3 h-56 w-56 rounded-full opacity-90"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #ffd9c4, #f4a582 70%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute bottom-[-40px] left-[18%] h-44 w-44 rounded-full opacity-90"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #ffd9c4, #ef9270 70%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-14 -top-16 h-52 w-52 rounded-full opacity-80"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #f2f7ee, #b9cdb2 75%)",
        }}
      />

      <div className="absolute right-4 top-4 z-10">
        <ThemeSwitch />
      </div>

      <div className="animate-page-in relative w-full max-w-md rounded-[22px] border border-white/80 bg-white/55 px-8 py-10 text-center shadow-[0_18px_44px_rgba(60,90,50,0.22)] backdrop-blur-xl dark:border-white/15 dark:bg-white/[0.07] dark:shadow-[0_18px_44px_rgba(0,0,0,0.45)]">
        <div className="animate-logo-pop mx-auto mb-1 flex justify-center text-emerald-900 dark:text-emerald-100">
          <Logo size={84} />
        </div>
        <h1 className="text-[26px] font-extrabold tracking-tight text-emerald-950 dark:text-emerald-50">
          Balaji Telecom
        </h1>
        <p className="mb-8 text-sm text-emerald-900/60 dark:text-emerald-100/60">
          Fiber Map · Login karo
        </p>

        <form onSubmit={handleSubmit} className="space-y-5 text-left">
          <div>
            <label
              htmlFor="username"
              className="mb-1 block text-sm font-semibold text-emerald-950 dark:text-emerald-50"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              value="Balajitelecom"
              readOnly
              className="w-full rounded-xl border border-white/90 bg-white/75 px-4 py-3 text-emerald-950 outline-none dark:border-white/15 dark:bg-white/10 dark:text-emerald-50"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1 block text-sm font-semibold text-emerald-950 dark:text-emerald-50"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-white/90 bg-white/75 px-4 py-3 pr-12 text-emerald-950 outline-none placeholder:text-emerald-900/40 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/30 dark:border-white/15 dark:bg-white/10 dark:text-emerald-50 dark:placeholder:text-emerald-100/40"
                placeholder="Password daalo"
                disabled={isLoading}
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-900/60 hover:text-emerald-900 dark:text-emerald-100/60 dark:hover:text-white"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                  </svg>
                ) : (
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-center text-sm font-medium text-red-600" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isLoading}
            className="w-full rounded-xl px-8 py-3.5 text-base font-bold text-white shadow-lg shadow-emerald-900/25 transition hover:shadow-xl hover:shadow-emerald-900/30 disabled:cursor-not-allowed disabled:opacity-50"
            style={{
              background: "linear-gradient(90deg, #2e5a3c, #1e4029)",
            }}
          >
            {isLoading ? "Login ho raha hai..." : "Login"}
          </button>
        </form>

        <div className="mt-6 text-center">
          <Link
            href="/forgot-password"
            className="text-sm font-medium text-emerald-800 underline hover:text-emerald-600 dark:text-emerald-200"
          >
            Forgot Password?
          </Link>
        </div>
      </div>
    </main>
  );
}