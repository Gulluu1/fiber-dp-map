"use client";

// Badlav record: kisne (Owner/Engineer) kab kya joda, badla ya hataya.
// Sirf Owner ko dikhta hai — Engineer ke liye ye card banta hi nahi,
// aur API par bhi Owner-only pakka hai.

import { useEffect, useState } from "react";
import { authFetch } from "@/lib/auth-fetch";
import { useAuth } from "@/app/providers/AuthProvider";

interface ActivityEntry {
  id: string;
  role: "owner" | "engineer";
  action: "joda" | "badla" | "hataya";
  entity: string;
  label: string;
  created_at: string;
}

export function BadlavRecordCard() {
  const { role } = useAuth();
  const [entries, setEntries] = useState<ActivityEntry[]>([]);
  const [tableMissing, setTableMissing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (role !== "owner") return;
    const ownerRole = role;
    let cancelled = false;
    // Ye card neeche hai — data khaali samay mein mangao, dashboard ka
    // upar wala hissa pehle khule, iske liye na ruke.
    const start = () => {
      if (!cancelled) void load();
    };
    const idleId =
      typeof window !== "undefined" && "requestIdleCallback" in window
        ? window.requestIdleCallback(start, { timeout: 1500 })
        : undefined;
    const timerId =
      idleId === undefined ? window.setTimeout(start, 600) : undefined;
    async function load() {
      try {
        const res = await authFetch("/api/activity", { headers: {} });
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data.entries) setEntries(data.entries);
        setTableMissing(!!data.tableMissing);
      } catch {
        // Record na aaye to dashboard baaki waise hi chale.
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    return () => {
      cancelled = true;
      if (idleId !== undefined && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleId);
      }
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [role]);

  if (role !== "owner") return null;

  return (
    <div className="mt-6 rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20">
      <h2 className="text-xl font-semibold text-white">Badlav record</h2>
      <p className="mt-1 text-sm text-slate-400">
        Kisne kab kya joda, badla ya hataya — naye badlav upar.
      </p>

      {isLoading ? (
        <p className="mt-4 text-sm text-slate-400">Record aa raha hai...</p>
      ) : tableMissing ? (
        <p className="mt-4 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm font-medium text-amber-300">
          Badlav record wali table abhi bani nahi hai. Pehle Supabase SQL Editor mein
          Badlav record + Pole/Joint wala SQL chalao, phir record yahan dikhega.
        </p>
      ) : entries.length === 0 ? (
        <p className="mt-4 text-sm text-slate-400">
          Abhi koi badlav record nahi hai. Kuch jodoge ya badloge to yahan dikhega.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-slate-800">
          {entries.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5">
              <span
                className={`rounded px-2 py-0.5 text-xs font-semibold ${
                  entry.role === "owner"
                    ? "border border-blue-500/30 bg-blue-500/20 text-blue-400"
                    : "border border-violet-500/30 bg-violet-500/20 text-violet-300"
                }`}
              >
                {entry.role === "owner" ? "Owner" : "Engineer"}
              </span>
              <span className="text-sm text-white">
                {entry.entity} {entry.action}: <span className="font-semibold">{entry.label}</span>
              </span>
              <span className="text-xs text-slate-500">
                {new Date(entry.created_at).toLocaleString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
