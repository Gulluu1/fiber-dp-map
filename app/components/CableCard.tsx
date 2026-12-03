"use client";

import { useAuth } from "@/app/providers/AuthProvider";

interface Cable {
  id: string;
  franchise: "GTPL" | "RADINET";
  name: string;
  core_count: number;
  created_at: string;
  cores: Array<{
    id: string;
    core_no: number;
    colour: string;
    is_main_line: boolean;
  }>;
}

interface CableCardProps {
  cable: Cable;
  onEdit: (cable: Cable) => void;
  onDelete: (id: string) => void;
  isDeleting: boolean;
  coreSizeOptions: number[];
}

export function CableCard({
  cable,
  onEdit,
  onDelete,
  isDeleting,
  coreSizeOptions,
}: CableCardProps) {
  const { role } = useAuth();
  const isOwner = role === "owner";
  const franchiseColor = cable.franchise === "GTPL" ? "emerald" : "amber";

  const mainLineCores = cable.cores.filter((c) => c.is_main_line).length;
  const totalCores = cable.cores.length;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20 transition-all hover:border-slate-700">
      <div className="flex items-start justify-between gap-4 mb-4">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-2">
            <h3 className="text-lg font-semibold text-white truncate">{cable.name}</h3>
            <span
              className={`px-2 py-0.5 rounded text-xs font-semibold ${
                cable.franchise === "GTPL"
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
              }`}
            >
              {cable.franchise}
            </span>
          </div>
          <p className="text-sm text-slate-400">
            Created: {new Date(cable.created_at).toLocaleDateString()}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="rounded-lg bg-slate-800/50 p-3">
          <p className="text-xs text-slate-500 uppercase tracking-wide">Total Cores</p>
          <p className="text-2xl font-bold text-white">{totalCores}</p>
        </div>
        <div className="rounded-lg bg-slate-800/50 p-3">
          <p className="text-xs text-slate-500 uppercase tracking-wide">Main Line Cores</p>
          <p className="text-2xl font-bold text-white">{mainLineCores}</p>
        </div>
      </div>

      <div className="mb-4">
        <p className="text-xs text-slate-500 uppercase tracking-wide mb-2">Core Colours (TIA-598)</p>
        <div className="flex flex-wrap gap-1.5">
          {cable.cores.slice(0, 24).map((core) => (
            <div
              key={core.id}
              className="flex items-center gap-1.5 px-2 py-1 rounded bg-slate-800 border border-slate-700"
              title={`Core ${core.core_no}: ${core.colour}${core.is_main_line ? " (Main)" : ""}`}
            >
              <span
                className="w-2 h-2 rounded border border-slate-600"
                style={{ backgroundColor: core.colour.toLowerCase() }}
              />
              <span className="text-xs font-mono text-slate-300">{core.core_no}</span>
              {core.is_main_line && (
                <span className="text-xs text-amber-400">★</span>
              )}
            </div>
          ))}
          {cable.cores.length > 24 && (
            <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700 text-xs text-slate-400">
              +{cable.cores.length - 24} more
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-3 pt-4 border-t border-slate-800">
        {isOwner && (
          <button
            onClick={() => onEdit(cable)}
            className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            Edit
          </button>
        )}
        {isOwner && (
          <button
            onClick={() => onDelete(cable.id)}
            disabled={isDeleting}
            className="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-400 disabled:opacity-50"
          >
            {isDeleting ? "Deleting..." : "Delete"}
          </button>
        )}
        {!isOwner && (
          <span className="flex-1 text-center text-sm text-slate-500">
            Owner only: Edit/Delete
          </span>
        )}
      </div>
    </div>
  );
}