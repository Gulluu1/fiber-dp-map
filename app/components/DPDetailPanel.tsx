"use client";

import { useAuth } from "@/app/providers/AuthProvider";
import { OutputsManager } from "@/app/components/OutputsManager";
import { PhotoSection } from "@/app/components/PhotoSection";
import { dpOutputHisaab, shortNumberList } from "@/lib/hisaab";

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
  customers?: Array<{ id: string; dp_id: string | null; output_no: number | null }>;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMeasure: () => void;
  isDeleting: boolean;
}

export function DPDetailPanel({
  dp,
  customers = [],
  onClose,
  onEdit,
  onDelete,
  onMeasure,
  isDeleting,
}: DPDetailPanelProps) {
  const { role } = useAuth();
  const isOwner = role === "owner";

  if (!dp) return null;

  const outputHisaab = dpOutputHisaab(dp, customers);

  return (
    <div className="flex min-h-0 flex-1 flex-col min-w-0 animate-slide-in-right">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className={`px-2 py-1 rounded text-xs font-semibold shrink-0 ${
              dp.franchise === "GTPL"
                ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
            }`}
          >
            {dp.franchise}
          </span>
          <h3 className="text-lg font-semibold text-white truncate">{dp.dp_number}</h3>
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0"
          aria-label="Close"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <DetailItem label="Cable" value={dp.cable?.name || "Unknown"} />
          <DetailItem label="Core" value={dp.input_core_no.toString()} />
          <DetailItem label="Power" value={`${dp.power_dbm} dBm`} />
          <div className="col-span-3">
            <DetailItem label="Coordinates" value={`${dp.latitude.toFixed(6)}, ${dp.longitude.toFixed(6)}`} />
          </div>
        </div>

        <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-3">
          <p className="text-sm font-semibold text-white">
            Output: {outputHisaab.bhare} bhare, {outputHisaab.khaali} khaali
            {outputHisaab.total > 0 ? ` (kul ${outputHisaab.total})` : ""}
          </p>
          {outputHisaab.total > 0 ? (
            <p className="mt-1 text-xs text-slate-400">
              Khaali output: {shortNumberList(outputHisaab.khaaliNumbers)}
              {outputHisaab.bhareNumbers.length > 0
                ? ` · Bhare output: ${shortNumberList(outputHisaab.bhareNumbers)}`
                : ""}
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-400">Abhi is DP par output bane nahi hain.</p>
          )}
        </div>

        <div className="border-t border-slate-800 pt-4">
          <PhotoSection kind="dp" id={dp.id} label="DP" />
        </div>

        <div className="border-t border-slate-800 pt-4">
          <OutputsManager
            dpId={dp.id}
            initialOutputs={dp.outputs}
            onOutputsChange={() => {}}
          />
        </div>

        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-500">
            Created: {new Date(dp.created_at).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex flex-col gap-3 p-4 border-t border-slate-800 bg-white/95 dark:bg-slate-900/50 flex-shrink-0">
        {isOwner && (
          <button
            onClick={onMeasure}
            className="min-h-12 w-full rounded-xl bg-violet-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-violet-500"
          >
            Measure from here
          </button>
        )}
        <div className="flex gap-3">
          {isOwner && (
            <button
              onClick={onEdit}
              className="min-h-12 flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
            >
              Edit DP
            </button>
          )}
          {isOwner && (
            <button
              onClick={onDelete}
              disabled={isDeleting}
              className="min-h-12 flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
            >
              {isDeleting ? "Deleting..." : "Delete DP"}
            </button>
          )}
          {!isOwner && (
            <button
              onClick={onClose}
              className="min-h-12 w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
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
    <div className="rounded-lg bg-slate-800/50 p-2.5 sm:p-3 border border-slate-700 min-w-0">
      <p className="text-[11px] sm:text-xs text-slate-500 uppercase tracking-wide">{label}</p>
      <p className="text-sm font-medium text-white truncate">{value}</p>
    </div>
  );
}