"use client";

import { useState, useEffect } from "react";

interface CableRouteFormProps {
  cables: Array<{ id: string; name: string; franchise: "GTPL" | "RADINET"; core_count: number }>;
  onSubmit: (data: { cableId: string; coreNumber: number }) => void;
  onCancel: () => void;
  isLoading: boolean;
  initialData?: { cableId: string; coreNumber: number } | null;
  sourceFranchise: "GTPL" | "RADINET";
}

export function CableRouteForm({ cables, onSubmit, onCancel, isLoading, initialData, sourceFranchise }: CableRouteFormProps) {
  const [cableId, setCableId] = useState("");
  const [coreNumber, setCoreNumber] = useState(1);

  const filteredCables = cables.filter(c => c.franchise === sourceFranchise);

  useEffect(() => {
    if (initialData) {
      setCableId(initialData.cableId);
      setCoreNumber(initialData.coreNumber);
    } else if (filteredCables.length > 0) {
      setCableId(filteredCables[0].id);
      setCoreNumber(1);
    }
  }, [initialData, filteredCables]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cableId) return;
    onSubmit({ cableId, coreNumber });
  };

  return (
    <div className="flex-1 flex flex-col animate-slide-in-right">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <h3 className="text-lg font-semibold text-white">Draw Cable Route</h3>
        <button onClick={onCancel} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors" aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">Cable *</label>
          <select
            value={cableId}
            onChange={(e) => setCableId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            required
          >
            {filteredCables.map(cable => (
              <option key={cable.id} value={cable.id}>
                {cable.name} ({cable.core_count} cores)
              </option>
            ))}
          </select>
          {filteredCables.length === 0 && (
            <p className="text-xs text-red-400">No cables available for {sourceFranchise}</p>
          )}
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">Core Number *</label>
          <input
            type="number"
            value={coreNumber}
            onChange={(e) => setCoreNumber(Math.max(1, parseInt(e.target.value) || 1))}
            min="1"
            max={filteredCables.find(c => c.id === cableId)?.core_count || 999}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            required
          />
          <p className="text-xs text-slate-500">
            Available cores: {filteredCables.find(c => c.id === cableId)?.core_count || "N/A"}
          </p>
        </div>

        {/* Route Summary */}
        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs font-medium text-slate-400 mb-2">Route Summary</p>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
              <p className="text-xs text-slate-500">Source</p>
              <p className="font-medium text-white">Tower / Main Point</p>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
              <p className="text-xs text-slate-500">Franchise</p>
              <p className="font-medium text-white">
                <span className={sourceFranchise === "GTPL" ? "text-emerald-400" : "text-amber-400"}>
                  {sourceFranchise}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-3 pt-4 border-t border-slate-800 flex-shrink-0">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading || !cableId || filteredCables.length === 0}
            className="flex-1 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-emerald-500 disabled:opacity-50"
          >
            {isLoading ? "Saving..." : "Save Cable Route"}
          </button>
        </div>
      </form>
    </div>
  );
}