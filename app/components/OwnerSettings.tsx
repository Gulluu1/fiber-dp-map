"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/app/providers/AuthProvider";

// Owner-only setting: Change Password + Authenticator (TOTP) setup.
// Engineer ko ye hissa dashboard par dikhta hi nahi.

const inputClass =
  "w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-3 text-white placeholder-slate-500 outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500";
const labelClass = "mb-1.5 block text-sm font-semibold text-slate-300";

type TargetRole = "owner" | "engineer";

function RoleSelector({
  value,
  onChange,
}: {
  value: TargetRole;
  onChange: (r: TargetRole) => void;
}) {
  return (
    <div className="flex gap-3">
      {(["owner", "engineer"] as const).map((r) => (
        <button
          key={r}
          type="button"
          onClick={() => onChange(r)}
          className={`flex-1 rounded-xl border-2 px-4 py-3 font-semibold capitalize transition ${
            value === r
              ? "border-emerald-500 bg-emerald-500/10 text-emerald-300"
              : "border-slate-700 text-slate-300 hover:border-slate-600"
          }`}
        >
          {r}
        </button>
      ))}
    </div>
  );
}

export function OwnerSettings() {
  const { role, logout } = useAuth();

  // Change Password
  const [targetRole, setTargetRole] = useState<TargetRole>("owner");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);

  // Authenticator setup
  const [totpRole, setTotpRole] = useState<TargetRole>("owner");
  const [totpStatus, setTotpStatus] = useState<{
    owner: boolean;
    engineer: boolean;
    migration_pending: boolean;
  } | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [totpError, setTotpError] = useState("");
  const [totpSuccess, setTotpSuccess] = useState("");
  const [totpBusy, setTotpBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const loadTotpStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/totp/status", {
        headers: { "x-user-role": "owner" },
      });
      const data = await res.json();
      if (res.ok) setTotpStatus(data);
    } catch {
      // chup chaap chhodo
    }
  }, []);

  useEffect(() => {
    if (role !== "owner") return;
    // Setting wala hissa neeche hai — jaankari khaali samay mein mangao,
    // dashboard ka upar wala hissa pehle khule.
    let cancelled = false;
    const start = () => {
      if (!cancelled) void loadTotpStatus();
    };
    const idleId =
      typeof window !== "undefined" && "requestIdleCallback" in window
        ? window.requestIdleCallback(start, { timeout: 1500 })
        : undefined;
    const timerId =
      idleId === undefined ? window.setTimeout(start, 600) : undefined;
    return () => {
      cancelled = true;
      if (idleId !== undefined && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleId);
      }
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [role, loadTotpStatus]);

  if (role !== "owner") return null;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError("");
    setPasswordSuccess("");
    if (targetRole === "owner" && !currentPassword) {
      setPasswordError("Apna current password likho");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("Naya password kam se kam 8 akshar ka rakho");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("Dono baar naya password ek jaisa likho");
      return;
    }
    setPasswordSaving(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": "owner",
        },
        body: JSON.stringify({
          target_role: targetRole,
          current_password: targetRole === "owner" ? currentPassword : undefined,
          new_password: newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasswordError(data.error || "Password nahi badla");
        return;
      }
      setPasswordSuccess(
        "Password badal gaya. Suraksha ke liye login page par bhej raha hoon..."
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => logout(), 1200);
    } catch {
      setPasswordError("Network error. Phir try karo.");
    } finally {
      setPasswordSaving(false);
    }
  };

  const clearSetup = () => {
    setQrDataUrl("");
    setSecretKey("");
    setSetupCode("");
    setConfirmReset(false);
  };

  const handleTotpRoleChange = (r: TargetRole) => {
    setTotpRole(r);
    clearSetup();
    setBackupCodes([]);
    setTotpError("");
    setTotpSuccess("");
  };

  const handleStartSetup = async () => {
    setTotpError("");
    setTotpSuccess("");
    setBackupCodes([]);
    setTotpBusy(true);
    try {
      const res = await fetch("/api/auth/totp/setup", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": "owner",
        },
        body: JSON.stringify({ target_role: totpRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTotpError(data.error || "Setup shuru nahi hua");
        return;
      }
      setQrDataUrl(data.qr_data_url);
      setSecretKey(data.secret_key);
      setSetupCode("");
    } catch {
      setTotpError("Network error. Phir try karo.");
    } finally {
      setTotpBusy(false);
    }
  };

  const handleEnableTotp = async (e: React.FormEvent) => {
    e.preventDefault();
    setTotpError("");
    setTotpSuccess("");
    setTotpBusy(true);
    try {
      const res = await fetch("/api/auth/totp/enable", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": "owner",
        },
        body: JSON.stringify({ target_role: totpRole, code: setupCode.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTotpError(data.error || "Enable nahi hua");
        return;
      }
      clearSetup();
      setBackupCodes(data.backup_codes || []);
      setTotpSuccess(
        `${totpRole === "owner" ? "Owner" : "Engineer"} ka Authenticator ON ho gaya. Ab login par password ke baad code lagega.`
      );
      loadTotpStatus();
    } catch {
      setTotpError("Network error. Phir try karo.");
    } finally {
      setTotpBusy(false);
    }
  };

  const handleResetTotp = async () => {
    setTotpError("");
    setTotpSuccess("");
    setTotpBusy(true);
    try {
      const res = await fetch("/api/auth/totp/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user-role": "owner",
        },
        body: JSON.stringify({ target_role: totpRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setTotpError(data.error || "Reset nahi hua");
        return;
      }
      clearSetup();
      setBackupCodes([]);
      setTotpSuccess(
        `${totpRole === "owner" ? "Owner" : "Engineer"} ka Authenticator band ho gaya. Purana code aur backup code ab nahi chalenge.`
      );
      loadTotpStatus();
    } catch {
      setTotpError("Network error. Phir try karo.");
    } finally {
      setTotpBusy(false);
    }
  };

  const totpOn = totpStatus ? totpStatus[totpRole] : false;

  return (
    <section className="mt-8 grid gap-6 lg:grid-cols-2">
      {/* Change Password */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20">
        <h2 className="text-xl font-semibold text-white">Change Password</h2>
        <p className="mt-1 text-sm text-slate-400">
          Sirf Owner ke liye. Password badalne ke baad login page par wapas
          jaoge.
        </p>
        <form onSubmit={handleChangePassword} className="mt-5 space-y-4">
          <div>
            <span className={labelClass}>Kiska password badalna hai?</span>
            <RoleSelector value={targetRole} onChange={setTargetRole} />
          </div>

          {targetRole === "owner" && (
            <div>
              <label htmlFor="currentPassword" className={labelClass}>
                Current Password (apna purana)
              </label>
              <input
                id="currentPassword"
                type={showPasswords ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                className={inputClass}
              />
            </div>
          )}

          <div>
            <label htmlFor="newPassword" className={labelClass}>
              Naya Password (kam se kam 8 akshar)
            </label>
            <input
              id="newPassword"
              type={showPasswords ? "text" : "password"}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="confirmNewPassword" className={labelClass}>
              Naya Password Phir Se
            </label>
            <input
              id="confirmNewPassword"
              type={showPasswords ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              autoComplete="new-password"
              className={inputClass}
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={showPasswords}
              onChange={(e) => setShowPasswords(e.target.checked)}
              className="h-4 w-4"
            />
            Password dikhao
          </label>

          {passwordError && (
            <p className="text-sm font-medium text-red-400" role="alert">
              {passwordError}
            </p>
          )}
          {passwordSuccess && (
            <p className="text-sm font-medium text-emerald-300" role="status">
              {passwordSuccess}
            </p>
          )}

          <button
            type="submit"
            disabled={passwordSaving}
            className="w-full rounded-xl bg-emerald-700 px-5 py-3.5 font-bold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {passwordSaving ? "Badla ja raha hai..." : "Password Badlo"}
          </button>
        </form>
      </div>

      {/* Authenticator setup */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20">
        <h2 className="text-xl font-semibold text-white">
          Authenticator Code (Login Suraksha)
        </h2>
        <p className="mt-1 text-sm text-slate-400">
          Google Authenticator app wala 6-digit code. Bilkul free, bina
          internet ke bhi chalta hai. ON hone par login mein captcha ki jagah
          ye code lagega.
        </p>

        {totpStatus?.migration_pending && (
          <p className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm font-semibold text-amber-200">
            Pehle Supabase mein migration SQL chalana hai, tabhi setup hoga.
            Tab tak login captcha se chalta rahega.
          </p>
        )}

        <div className="mt-5 space-y-4">
          <div>
            <span className={labelClass}>Kiska Authenticator setup karna hai?</span>
            <RoleSelector value={totpRole} onChange={handleTotpRoleChange} />
          </div>

          <p className="rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-sm font-semibold text-slate-200">
            {totpRole === "owner" ? "Owner" : "Engineer"} ka Authenticator:{" "}
            {totpStatus === null ? "..." : totpOn ? "ON hai" : "OFF hai (captcha chal raha hai)"}
          </p>

          {!qrDataUrl && backupCodes.length === 0 && (
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={handleStartSetup}
                disabled={totpBusy}
                className="flex-1 rounded-xl bg-emerald-700 px-5 py-3.5 font-bold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {totpBusy
                  ? "Ruko..."
                  : totpOn
                    ? "Dobara Setup Karo (naya QR)"
                    : "Setup Shuru Karo (QR dikhao)"}
              </button>
              {totpOn && !confirmReset && (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  disabled={totpBusy}
                  className="flex-1 rounded-xl border-2 border-red-500/60 px-5 py-3.5 font-bold text-red-300 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Authenticator Band Karo
                </button>
              )}
            </div>
          )}

          {confirmReset && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4">
              <p className="text-sm font-semibold text-red-200">
                Pakka band karna hai? Purana code aur backup code band ho
                jayenge, login phir captcha par aayega.
              </p>
              <div className="mt-3 flex gap-3">
                <button
                  type="button"
                  onClick={handleResetTotp}
                  disabled={totpBusy}
                  className="flex-1 rounded-xl bg-red-600 px-4 py-3 font-bold text-white transition hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {totpBusy ? "Ruko..." : "Haan, Band Karo"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  disabled={totpBusy}
                  className="flex-1 rounded-xl border border-slate-600 px-4 py-3 font-bold text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {qrDataUrl && (
            <form onSubmit={handleEnableTotp} className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-center">
                <p className="text-sm font-semibold text-slate-200">
                  1. Phone mein Google Authenticator app kholo
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  2. + dabakar &quot;Scan a QR code&quot; se ye QR scan karo
                </p>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={qrDataUrl}
                  alt="Authenticator setup QR code"
                  className="mx-auto mt-3 h-56 w-56 rounded-xl bg-white p-2"
                />
                <p className="mt-3 text-sm text-slate-400">
                  QR scan na ho to app mein &quot;Enter a setup key&quot; mein
                  ye key dalo:
                </p>
                <p className="mt-1 break-all font-mono text-base font-bold tracking-wider text-white">
                  {secretKey}
                </p>
                <p className="mt-2 text-xs font-semibold text-amber-300">
                  Ye QR/key kisi ko mat bhejo. Sirf ek baar dikhta hai.
                </p>
              </div>
              <div>
                <label htmlFor="setupCode" className={labelClass}>
                  3. App mein dikh raha 6-digit code likho
                </label>
                <input
                  id="setupCode"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={setupCode}
                  onChange={(e) =>
                    setSetupCode(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="------"
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 px-4 py-4 text-center font-mono text-3xl font-bold tracking-[0.4em] text-white outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>
              <div className="flex gap-3">
                <button
                  type="submit"
                  disabled={totpBusy || setupCode.length !== 6}
                  className="flex-1 rounded-xl bg-emerald-700 px-5 py-3.5 font-bold text-white transition hover:bg-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {totpBusy ? "Check ho raha hai..." : "Code Sahi Hai, ON Karo"}
                </button>
                <button
                  type="button"
                  onClick={clearSetup}
                  disabled={totpBusy}
                  className="rounded-xl border border-slate-600 px-5 py-3.5 font-bold text-slate-200 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {backupCodes.length > 0 && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
              <p className="font-bold text-amber-200">
                Backup Code — abhi kagaz par likh lo!
              </p>
              <p className="mt-1 text-sm text-amber-100/80">
                Phone kho jaye ya app delete ho jaye to inhi code se login
                hoga. Har code sirf ek baar chalega. Ye code phir nahi
                dikhenge.
              </p>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {backupCodes.map((c) => (
                  <span
                    key={c}
                    className="rounded-lg bg-slate-900/80 px-3 py-2 text-center font-mono text-lg font-bold tracking-widest text-white"
                  >
                    {c}
                  </span>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setBackupCodes([])}
                className="mt-4 w-full rounded-xl bg-amber-600 px-5 py-3 font-bold text-white transition hover:bg-amber-500"
              >
                Likh Liya, Band Karo
              </button>
            </div>
          )}

          {totpError && (
            <p className="text-sm font-medium text-red-400" role="alert">
              {totpError}
            </p>
          )}
          {totpSuccess && (
            <p className="text-sm font-medium text-emerald-300" role="status">
              {totpSuccess}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
