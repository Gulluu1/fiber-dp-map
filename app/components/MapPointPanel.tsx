"use client";

// Pole / Joint point ka panel: naya dalna, jaankari dekhna, badalna.
// Dalna/badlana Owner + Engineer dono, hatana sirf Owner.

import { useEffect, useState } from "react";
import { CORE_COLOURS, coreColourInfo, mapPointLabel, type MapPoint } from "@/lib/map-point";

export interface MapPointFormData {
  kind: "pole" | "joint";
  name: string;
  note: string;
  coreNo: number | null;
  coreColour: string | null;
}

interface MapPointPanelProps {
  point: MapPoint | null; // null = naya point dal raha hai
  latitude: number;
  longitude: number;
  isOwner: boolean;
  isLoading: boolean;
  isDeleting: boolean;
  onSave: (data: MapPointFormData) => void;
  onDelete: () => void;
  onClose: () => void;
}

const inputClass =
  "w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";
const labelClass = "block text-xs font-medium text-slate-400";

export function MapPointPanel({
  point,
  latitude,
  longitude,
  isOwner,
  isLoading,
  isDeleting,
  onSave,
  onDelete,
  onClose,
}: MapPointPanelProps) {
  const [kind, setKind] = useState<"pole" | "joint">("pole");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [coreNo, setCoreNo] = useState("");
  const [coreColour, setCoreColour] = useState<string | null>(null);
  const [editing, setEditing] = useState(!point);

  useEffect(() => {
    if (point) {
      setKind(point.kind);
      setName(point.name || "");
      setNote(point.note || "");
      setCoreNo(point.core_no != null ? String(point.core_no) : "");
      setCoreColour(point.core_colour || null);
      setEditing(false);
    } else {
      setKind("pole");
      setName("");
      setNote("");
      setCoreNo("");
      setCoreColour(null);
      setEditing(true);
    }
  }, [point]);

  const title = point ? mapPointLabel(point) : "Pole / Joint dalo";

  return (
    <div className="flex min-h-0 flex-1 flex-col animate-slide-in-right">
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="px-2 py-1 rounded text-xs font-semibold shrink-0 bg-slate-500/20 text-slate-300 border border-slate-500/30">
            {point ? (point.kind === "pole" ? "Pole" : "Joint") : "Naya point"}
          </span>
          <h3 className="text-lg font-semibold text-white truncate">{title}</h3>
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

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {!editing && point ? (
          <>
            <div className="grid grid-cols-2 gap-2 sm:gap-3">
              <div className="rounded-lg bg-slate-800/50 p-2.5 sm:p-3 border border-slate-700 min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-500 uppercase tracking-wide">Type</p>
                <p className="text-sm font-medium text-white">{point.kind === "pole" ? "Pole" : "Joint"}</p>
              </div>
              <div className="rounded-lg bg-slate-800/50 p-2.5 sm:p-3 border border-slate-700 min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-500 uppercase tracking-wide">Naam</p>
                <p className="text-sm font-medium text-white truncate">{point.name || "Naam nahi diya"}</p>
              </div>
              <div className="rounded-lg bg-slate-800/50 p-2.5 sm:p-3 border border-slate-700 min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-500 uppercase tracking-wide">Core</p>
                <p className="text-sm font-medium text-white">{point.core_no != null ? `Core ${point.core_no}` : "Core nahi diya"}</p>
              </div>
              <div className="rounded-lg bg-slate-800/50 p-2.5 sm:p-3 border border-slate-700 min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-500 uppercase tracking-wide">Core colour</p>
                {point.core_colour ? (
                  <p className="flex items-center gap-2 text-sm font-medium text-white">
                    <span aria-hidden="true" className="inline-block h-4 w-4 shrink-0 rounded-full border border-white/60" style={{ backgroundColor: coreColourInfo(point.core_colour)?.hex || "#94a3b8" }} />
                    {point.core_colour}
                  </p>
                ) : (
                  <p className="text-sm font-medium text-white">Colour nahi diya</p>
                )}
              </div>
              <div className="col-span-2 rounded-lg bg-slate-800/50 p-2.5 sm:p-3 border border-slate-700 min-w-0">
                <p className="text-[11px] sm:text-xs text-slate-500 uppercase tracking-wide">Coordinates</p>
                <p className="text-sm font-medium text-white">
                  {point.latitude.toFixed(6)}, {point.longitude.toFixed(6)}
                </p>
              </div>
            </div>
            {point.note && (
              <div className="rounded-lg border border-slate-700 bg-slate-800/50 p-3">
                <p className="text-[11px] sm:text-xs text-slate-500 uppercase tracking-wide">Note</p>
                <p className="mt-1 text-sm text-white">{point.note}</p>
              </div>
            )}
          </>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSave({ kind, name: name.trim(), note: note.trim(), coreNo: coreNo.trim() ? Number(coreNo) : null, coreColour });
            }}
            className="space-y-4"
          >
            <div className="space-y-2">
              <label className={labelClass}>Kya hai ye point *</label>
              <div className="flex gap-3">
                <label
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 cursor-pointer transition-all ${
                    kind === "pole" ? "border-slate-300 bg-slate-500/20" : "border-slate-700 hover:border-slate-600"
                  }`}
                >
                  <input type="radio" name="map-point-kind" value="pole" checked={kind === "pole"} onChange={() => setKind("pole")} className="sr-only" />
                  <span className="font-medium text-slate-200">Pole</span>
                </label>
                <label
                  className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 cursor-pointer transition-all ${
                    kind === "joint" ? "border-orange-400 bg-orange-500/10" : "border-slate-700 hover:border-slate-600"
                  }`}
                >
                  <input type="radio" name="map-point-kind" value="joint" checked={kind === "joint"} onChange={() => setKind("joint")} className="sr-only" />
                  <span className="font-medium text-orange-300">Joint</span>
                </label>
              </div>
            </div>

            <div className="space-y-2">
              <label className={labelClass}>Naam (chaaho to)</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={kind === "pole" ? "e.g., Sai Mandir wala pole" : "e.g., Chhota Phatak joint"}
                className={inputClass}
                autoFocus
              />
            </div>

            <div className="space-y-2">
              <label className={labelClass}>Kaun sa core joda hai (chaaho to)</label>
              <input
                type="number"
                min={1}
                max={288}
                inputMode="numeric"
                value={coreNo}
                onChange={(e) => setCoreNo(e.target.value)}
                placeholder="e.g., 1"
                className={inputClass}
              />
            </div>

            <div className="space-y-2">
              <label className={labelClass}>Core ka colour (chaaho to)</label>
              <div className="grid grid-cols-3 gap-2">
                {CORE_COLOURS.map((colour, index) => (
                  <button
                    key={colour.name}
                    type="button"
                    onClick={() => setCoreColour(coreColour === colour.name ? null : colour.name)}
                    aria-pressed={coreColour === colour.name}
                    className={`flex min-h-11 items-center gap-2 rounded-lg border-2 px-2 py-2 text-left text-xs font-semibold transition-all ${
                      coreColour === colour.name
                        ? "border-white bg-slate-700 text-white"
                        : "border-slate-700 bg-slate-800/50 text-slate-300 hover:border-slate-500"
                    }`}
                  >
                    <span aria-hidden="true" className="inline-block h-4 w-4 shrink-0 rounded-full border border-white/60" style={{ backgroundColor: colour.hex }} />
                    {index + 1}. {colour.name}
                  </button>
                ))}
              </div>
              {coreColour && (
                <button type="button" onClick={() => setCoreColour(null)} className="text-xs font-semibold text-slate-400 underline">
                  Colour hatao
                </button>
              )}
            </div>

            <div className="space-y-2">
              <label className={labelClass}>Note (chaaho to)</label>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Kuch khaas baat ho to likho"
                rows={2}
                className={`${inputClass} resize-none`}
              />
            </div>

            <p className="text-xs text-slate-500">
              Jagah: {latitude.toFixed(6)}, {longitude.toFixed(6)}
            </p>

            <div className="flex gap-3 pb-2">
              <button
                type="button"
                onClick={() => (point ? setEditing(false) : onClose())}
                className="min-h-12 flex-1 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="min-h-12 flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
              >
                {isLoading ? "Save ho raha hai..." : point ? "Save karo" : "Point dalo"}
              </button>
            </div>
          </form>
        )}
      </div>

      {!editing && point && (
        <div className="flex gap-3 p-4 border-t border-slate-800 bg-white/95 dark:bg-slate-900/50 flex-shrink-0">
          <button
            onClick={() => setEditing(true)}
            className="min-h-12 flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500"
          >
            Edit karo
          </button>
          {isOwner && (
            <button
              onClick={onDelete}
              disabled={isDeleting}
              className="min-h-12 flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500 disabled:opacity-50"
            >
              {isDeleting ? "Hat raha hai..." : "Hatao"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
