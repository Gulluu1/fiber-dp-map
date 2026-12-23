"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/app/providers/AuthProvider";
import { ThemeSwitch } from "@/app/providers/ThemeProvider";
import { Logo } from "@/app/components/Logo";
import Link from "next/link";

export default function LoginPage() {
  const { login, verifyTotp, isLoading } = useAuth();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [captchaCode, setCaptchaCode] = useState("");
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaInput, setCaptchaInput] = useState("");
  // step: password -> captcha (Authenticator OFF) ya totp (Authenticator ON)
  const [step, setStep] = useState<"password" | "captcha" | "totp">("password");
  const [challengeToken, setChallengeToken] = useState("");
  const [codeInput, setCodeInput] = useState("");
  const [useBackupCode, setUseBackupCode] = useState(false);

  const loadCaptcha = async () => {
    try {
      const res = await fetch("/api/auth/captcha");
      const data = await res.json();
      setCaptchaCode(data.code || "");
      setCaptchaToken(data.token || "");
      setCaptchaInput("");
    } catch { setCaptchaCode(""); }
  };

  const goDashboard = () => {
    router.push("/dashboard");
    router.refresh();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const result =
        step === "captcha"
          ? await login(password, captchaInput, captchaToken)
          : await login(password);
      if (result.status === "ok") {
        goDashboard();
      } else if (result.status === "totp") {
        setChallengeToken(result.challengeToken);
        setCodeInput("");
        setUseBackupCode(false);
        setStep("totp");
      } else if (result.status === "captcha") {
        setCaptchaCode(result.code);
        setCaptchaToken(result.token);
        setCaptchaInput("");
        setStep("captcha");
      } else {
        setError(result.message);
        if (step === "captcha") loadCaptcha();
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsSubmitting(true);
    try {
      const result = await verifyTotp(challengeToken, codeInput.trim());
      if (result.status === "ok") {
        goDashboard();
      } else if (result.status === "error") {
        setError(result.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const backToPassword = () => {
    setStep("password");
    setError("");
    setCodeInput("");
    setCaptchaInput("");
  };

  if (isLoading) {
    return (
      <main className="flex min-h-[calc(100dvh-4rem)] items-center justify-center px-4">
        <p className="text-emerald-900 dark:text-emerald-100">Loading...</p>
      </main>
    );
  }

  return (
    <main className="relative flex min-h-[calc(100dvh-4rem)] items-center justify-center overflow-x-clip px-4 py-8 sm:px-6 sm:py-12">
      {/* Peach balls */}
      <div
        aria-hidden="true"
        className="animate-ball-a pointer-events-none absolute -left-16 top-24 h-56 w-56 rounded-full opacity-80"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #ffd9c4, #f4a582 55%, #e07a4f)",
        }}
      />
      <div
        aria-hidden="true"
        className="animate-ball-b pointer-events-none absolute right-10 top-16 h-36 w-36 rounded-full opacity-80"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #ffe3d3, #f7b08c 55%, #e58a5f)",
        }}
      />
      <div
        aria-hidden="true"
        className="animate-ball-c pointer-events-none absolute bottom-16 right-1/4 h-24 w-24 rounded-full opacity-70"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #ffd9c4, #f4a582 55%, #e07a4f)",
        }}
      />
      <div
        aria-hidden="true"
        className="animate-ball-b pointer-events-none absolute bottom-24 left-1/4 h-16 w-16 rounded-full opacity-60"
        style={{
          background:
            "radial-gradient(circle at 35% 30%, #ffe3d3, #f7b08c 55%, #e58a5f)",
        }}
      />

      <div className="absolute right-4 top-4 z-10">
        <ThemeSwitch />
      </div>

      <div className="animate-rise relative z-10 w-full max-w-md rounded-[28px] border border-emerald-900/15 bg-white/90 px-5 py-7 shadow-2xl shadow-emerald-900/25 dark:border-white/15 dark:bg-[#14261a]/95 sm:px-8 sm:py-8">
        <div className="mb-6 text-center">
          <div className="animate-logo-pop mx-auto mb-2 flex justify-center text-emerald-900 dark:text-emerald-100">
            <Logo size={72} />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-emerald-950 dark:text-white">
            Balaji Telecom
          </h1>
          <p className="mt-1 text-sm font-medium text-emerald-900/60 dark:text-emerald-100/60">
            Fiber Map
          </p>
        </div>

        {step === "totp" ? (
          <form onSubmit={handleVerifyCode} className="space-y-5">
            <div className="text-center">
              <p className="text-base font-bold text-emerald-950 dark:text-white">
                Authenticator Code Likho
              </p>
              <p className="mt-1 text-sm text-emerald-900/70 dark:text-emerald-100/70">
                {useBackupCode
                  ? "Kagaz par likha backup code dalo. Ek code sirf ek baar chalega."
                  : "Google Authenticator app mein Balaji Telecom ke neeche dikh raha 6 number ka code dalo."}
              </p>
            </div>
            {useBackupCode ? (
              <input
                id="backupCode"
                type="text"
                autoComplete="off"
                maxLength={9}
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="XXXX-XXXX"
                required
                autoFocus
                className="w-full rounded-2xl border border-emerald-900/25 bg-white px-4 py-4 text-center font-mono text-2xl font-bold tracking-[0.3em] text-emerald-950 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/30 dark:bg-white/10 dark:text-white"
              />
            ) : (
              <input
                id="totpCode"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={codeInput}
                onChange={(e) =>
                  setCodeInput(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                placeholder="------"
                required
                autoFocus
                className="w-full rounded-2xl border border-emerald-900/25 bg-white px-4 py-4 text-center font-mono text-3xl font-bold tracking-[0.4em] text-emerald-950 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/30 dark:bg-white/10 dark:text-white"
              />
            )}
            {error && (
              <p className="text-center text-sm font-medium text-red-600 dark:text-red-400" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={
                isSubmitting ||
                (useBackupCode
                  ? codeInput.replace(/[^A-Z0-9]/gi, "").length !== 8
                  : codeInput.length !== 6)
              }
              className="keep-white-text w-full rounded-full bg-gradient-to-b from-[#2e5a3c] to-[#1e4029] px-8 py-3.5 text-base font-bold text-white shadow-lg shadow-emerald-900/30 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? "Check ho raha hai..." : "Code Verify karke Login"}
            </button>
            <div className="flex items-center justify-between text-sm font-semibold">
              <button
                type="button"
                onClick={backToPassword}
                className="text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-200"
              >
                ← Wapas
              </button>
              <button
                type="button"
                onClick={() => { setUseBackupCode(!useBackupCode); setCodeInput(""); setError(""); }}
                className="text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-200"
              >
                {useBackupCode ? "Authenticator code use karo" : "Backup code use karo"}
              </button>
            </div>
          </form>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label
              htmlFor="username"
              className="mb-1.5 block text-sm font-semibold text-emerald-950 dark:text-emerald-50"
            >
              Username
            </label>
            <input
              id="username"
              type="text"
              value="Balajitelecom"
              readOnly
              className="w-full rounded-2xl border border-emerald-900/25 bg-white px-4 py-3 text-emerald-950 outline-none dark:border-white/10 dark:bg-white/10 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-1.5 block text-sm font-semibold text-emerald-950 dark:text-emerald-50"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-2xl border border-emerald-900/25 bg-white px-4 py-3 pr-12 text-emerald-950 placeholder-emerald-900/40 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/30 dark:border-white/10 dark:bg-white/10 dark:text-white dark:placeholder-emerald-100/40"
                placeholder="Enter password"
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-emerald-900/50 transition hover:text-emerald-900 dark:text-emerald-100/50 dark:hover:text-white"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? (
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
                    />
                  </svg>
                ) : (
                  <svg
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                    />
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                    />
                  </svg>
                )}
              </button>
            </div>
          </div>


          {step === "captcha" && (
          <div>
            <label htmlFor="captcha" className="mb-2 block text-sm font-semibold text-emerald-900 dark:text-emerald-100">Captcha Code</label>
            <div className="flex items-center gap-3">
              <span className="shrink-0 select-none rounded-xl bg-emerald-900 px-3 py-3 font-mono text-base font-bold tracking-[0.2em] text-white line-through decoration-orange-400 decoration-2 sm:px-4 sm:text-lg sm:tracking-[0.3em]">{captchaCode || "....."}</span>
              <button type="button" onClick={loadCaptcha} aria-label="Naya captcha" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-lg font-bold text-emerald-900 hover:bg-emerald-900/10 dark:text-emerald-50">↻</button>
              <input id="captcha" type="text" value={captchaInput} onChange={(e) => setCaptchaInput(e.target.value.toUpperCase())} placeholder="Code likho" autoComplete="off" required autoFocus className="min-h-12 min-w-0 flex-1 rounded-xl border border-emerald-900/25 bg-white px-3 py-3 font-mono text-base uppercase tracking-widest text-emerald-950 outline-none focus:border-emerald-600 dark:bg-white/10 dark:text-emerald-50 sm:px-4" />
            </div>
          </div>
          )}

          {error && (
            <p className="text-center text-sm font-medium text-red-600 dark:text-red-400" role="alert">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="keep-white-text w-full rounded-full bg-gradient-to-b from-[#2e5a3c] to-[#1e4029] px-8 py-3.5 text-base font-bold text-white shadow-lg shadow-emerald-900/30 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? "Login ho raha hai..." : "Login"}
          </button>
          {step === "captcha" && (
            <button
              type="button"
              onClick={backToPassword}
              className="w-full text-center text-sm font-semibold text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-200"
            >
              ← Wapas
            </button>
          )}
        </form>
        )}

        <p className="mt-5 border-t border-emerald-900/10 pt-4 text-center text-sm dark:border-white/10">
          <Link
            href="/forgot-password"
            className="font-semibold text-emerald-800 underline-offset-4 hover:underline dark:text-emerald-200"
          >
            Forgot Password?
          </Link>
        </p>
      </div>
    </main>
  );
}
