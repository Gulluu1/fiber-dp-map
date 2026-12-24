"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/app/providers/AuthProvider";

// DP/Tower panel mein photo wala hissa. Dalna/badlana Owner + Engineer,
// hatana sirf Owner. Photo browser mein chhoti karke bheji jati hai.

interface PhotoSectionProps {
  kind: "dp" | "tower";
  id: string;
  label: string;
}

async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxSide = 1280;
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Photo taiyaar nahi ho payi");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

export function PhotoSection({ kind, id, label }: PhotoSectionProps) {
  const { role } = useAuth();
  const isOwner = role === "owner";
  const fileRef = useRef<HTMLInputElement>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [setupMissing, setSetupMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [big, setBig] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/photos?kind=${kind}&id=${id}`, {
        headers: { "x-user-role": role || "" },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setPhotoUrl(data.photoUrl || null);
        setSetupMissing(Boolean(data.setupMissing));
      }
    } catch {
      // Photo na aaye to panel baaki kaam karta rahe.
    }
  }, [kind, id, role]);

  useEffect(() => {
    setPhotoUrl(null);
    setError("");
    setBig(false);
    load();
  }, [load]);

  const onPick = async (file: File | undefined) => {
    if (!file) return;
    setError("");
    if (!file.type.startsWith("image/")) {
      setError("Sirf photo wali file chuno.");
      return;
    }
    setBusy(true);
    try {
      const imageBase64 = await compressImage(file);
      const res = await fetch("/api/photos", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-role": role || "" },
        body: JSON.stringify({ kind, id, imageBase64 }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Photo nahi dal payi, dobara koshish karo.");
        return;
      }
      setSetupMissing(false);
      setPhotoUrl(data.photoUrl || null);
      if (!data.photoUrl) load();
    } catch {
      setError("Photo nahi dal payi, dobara koshish karo.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onRemove = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/photos?kind=${kind}&id=${id}`, {
        method: "DELETE",
        headers: { "x-user-role": role || "" },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Photo nahi hat payi.");
        return;
      }
      setPhotoUrl(null);
      setBig(false);
    } catch {
      setError("Photo nahi hat payi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <p className="mb-2 text-xs font-medium text-slate-400">{label} Photo</p>
      {photoUrl ? (
        <button type="button" onClick={() => setBig((v) => !v)} className="block w-full" aria-label="Photo badi karke dekho">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt={`${label} photo`}
            className={`w-full rounded-xl border border-slate-700 object-cover ${big ? "max-h-[70vh]" : "max-h-44"}`}
          />
        </button>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-800/50 px-4 py-5 text-center text-sm text-slate-400">
          Abhi photo nahi dali hai
        </div>
      )}

      {setupMissing && (
        <p className="mt-2 text-xs text-amber-400">
          Photo wala SQL abhi chala nahi hai. Pehle Supabase SQL Editor mein photo wala SQL chalao, phir photo dalegi.
        </p>
      )}
      {error && <p className="mt-2 text-xs text-red-400" role="alert">{error}</p>}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => onPick(e.target.files?.[0])}
      />
      <div className="mt-3 flex gap-3">
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="min-h-11 flex-1 rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-500 disabled:opacity-50"
        >
          {busy ? "Ruko..." : photoUrl ? "Photo badlo" : "Photo dalo"}
        </button>
        {isOwner && photoUrl && (
          <button
            type="button"
            disabled={busy}
            onClick={onRemove}
            className="min-h-11 flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
          >
            Photo hatao
          </button>
        )}
      </div>
    </div>
  );
}
