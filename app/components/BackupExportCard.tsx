"use client";

import { useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { useAuth } from "@/app/providers/AuthProvider";

// Backup/Export — sirf Owner ko dashboard par dikhta hai.
// Excel (.xlsx), JSON aur map drawing PDF — teeno file tareekh ke saath download hoti hain.

export function BackupExportCard() {
  const { role } = useAuth();
  const [busy, setBusy] = useState<"xlsx" | "json" | "pdf" | null>(null);
  const [error, setError] = useState("");

  if (role !== "owner") return null;

  const download = async (format: "xlsx" | "json" | "pdf") => {
    setBusy(format);
    setError("");
    try {
      const res = await authFetch(`/api/backup?format=${format}`, {
              });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Backup nahi ban paya, dobara koshish karo.");
        return;
      }
      const blob = await res.blob();
      const today = new Date().toISOString().slice(0, 10);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download =
        format === "pdf"
          ? `fiber-dp-map-drawing-${today}.pdf`
          : `fiber-dp-map-backup-${today}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError("Backup nahi ban paya, dobara koshish karo.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20">
      <h2 className="mb-1 text-xl font-semibold text-white">Backup / Export</h2>
      <p className="mb-5 text-sm text-slate-400">
        Poora data ek file mein download karo — DP, Tower, Cable Lines aur Customers.
        Map drawing PDF offline bhi khulegi aur print bhi hogi.
      </p>
      {error && (
        <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/20 p-3 text-sm text-red-400" role="alert">
          {error}
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => download("xlsx")}
          className="min-h-14 rounded-xl bg-emerald-600 px-4 py-4 text-lg font-bold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
        >
          {busy === "xlsx" ? "Ban raha hai..." : "Excel file download karo"}
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => download("json")}
          className="min-h-14 rounded-xl bg-sky-600 px-4 py-4 text-lg font-bold text-white transition-colors hover:bg-sky-500 disabled:opacity-50"
        >
          {busy === "json" ? "Ban raha hai..." : "JSON backup download karo"}
        </button>
        <button
          type="button"
          disabled={busy !== null}
          onClick={() => download("pdf")}
          className="min-h-14 rounded-xl bg-violet-600 px-4 py-4 text-lg font-bold text-white transition-colors hover:bg-violet-500 disabled:opacity-50 sm:col-span-2"
        >
          {busy === "pdf" ? "Drawing ban rahi hai..." : "Map drawing download karo (PDF)"}
        </button>
      </div>
    </div>
  );
}
