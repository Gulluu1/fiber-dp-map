"use client";

import { useAuth } from "@/app/providers/AuthProvider";
import { OutputsManager } from "@/app/components/OutputsManager";

interface DPDetailPanelProps {
  dp: {
    id: string;
    dp_number: string;
    franchise: "GTPL" | "RADINET";
    cable_id: string;
    input_core_no: number;
    power_dbm: number;
    latitude: number;
    longitude: number;
    created_at: string;
    cable: {
      id: string;
      franchise: "GTPL" | "RADINET";
      name: string;
      core_count: number;
    } | null;
    outputs: Array<{
      id: string;
      output_no: number;
      colour: string;
      power_dbm: number;
    }>;
  } | null;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  isDeleting: boolean;
}

export function DPDetailPanel({
  dp,
  onClose,
  onEdit,
  onDelete,
  isDeleting,
}: DPDetailPanelProps) {
  const { role } = useAuth();
  const isOwner = role === "owner";

  if (!dp) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

      <div className="relative w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 shadow-2xl shadow-black/50 overflow-hidden animate-slide-up">
        <div className="flex items-center justify-between p-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <span
              className={`px-2 py-1 rounded text-xs font-semibold ${
                dp.franchise === "GTPL"
                  ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
              }`}
            >
              {dp.franchise}
            </span>
            <h3 className="text-lg font-semibold text-white">{dp.dp_number}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="18" y1="6" x2="6" y2="18" />
              <line x1="6" y1="6" x2="18" y2="18" />
            </svg>
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-4">
            <DetailItem label="Cable" value={dp.cable?.name || "Unknown"} />
            <DetailItem label="Input Core" value={dp.input_core_no.toString()} />
            <DetailItem label="Input Power" value={`${dp.power_dbm} dBm`} />
            <DetailItem label="Coordinates" value={`${dp.latitude.toFixed(6)}, ${dp.longitude.toFixed(6)}`} />
          </div>

          <div className="border-t border-slate-800 pt-4">
            <OutputsManager
              dpId={dp.id}
              initialOutputs={dp.outputs}
              onOutputsChange={() => {}} // Panel is read-only for outputs; editing via DP edit form
            />
          </div>

          <div className="border-t border-slate-800 pt-4">
            <p className="text-xs text-slate-500">
              Created: {new Date(dp.created_at).toLocaleString()}
            </p>
          </div>
        </div>

        <div className="flex gap-3 p-4 border-t border-slate-800 bg-slate-900/50">
          {isOwner && (
            <button
              onClick={onEdit}
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
            >
              Edit DP
            </button>
          )}
          {isOwner && (
            <button
              onClick={onDelete}
              disabled={isDeleting}
              className="flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
            >
              {isDeleting ? "Deleting..." : "Delete DP"}
            </button>
          )}
          {!isOwner && (
            <button
              onClick={onClose}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
            >
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
      <p className="text-xs text-slate-500 uppercase tracking-wide">{label}</p>
      <p className="text-sm font-medium text-white truncate">{value}</p>
    </div>
  );
}