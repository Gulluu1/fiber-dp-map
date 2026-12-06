"use client";

import { useState, useEffect } from "react";

interface TowerFormProps {
  latitude: number;
  longitude: number;
  onSubmit: (data: { name: string; franchise: "GTPL" | "RADINET"; description: string; id?: string }) => void;
  onCancel: () => void;
  isLoading: boolean;
  initialData?: {
    id: string;
    name: string;
    franchise: "GTPL" | "RADINET";
    description: string | null;
  } | null;
  isEditing?: boolean;
}

export function TowerForm({ latitude, longitude, onSubmit, onCancel, isLoading, initialData, isEditing }: TowerFormProps) {
  const [name, setName] = useState("");
  const [franchise, setFranchise] = useState<"GTPL" | "RADINET">("GTPL");
  const [description, setDescription] = useState("");

  useEffect(() => {
    if (initialData) {
      setName(initialData.name);
      setFranchise(initialData.franchise);
      setDescription(initialData.description || "");
    } else {
      setName("");
      setFranchise("GTPL");
      setDescription("");
    }
  }, [initialData]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({
      name: name.trim(),
      franchise,
      description: description.trim(),
      id: initialData?.id
    });
  };

  return (
    <div className="flex-1 flex flex-col animate-slide-in-right">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <h3 className="text-lg font-semibold text-white">{isEditing ? "Edit Tower / Main Point" : "Add Tower / Main Point"}</h3>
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
          <label className="block text-xs font-medium text-slate-400">Tower Name *</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Main Tower, Sector 5 Hub"
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            required
            autoFocus
          />
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">Franchise *</label>
          <div className="flex gap-3">
            <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 cursor-pointer transition-all
              ${franchise === "GTPL" ? "border-emerald-500 bg-emerald-500/10" : "border-slate-700 hover:border-slate-600"}`}>
              <input
                type="radio"
                name="franchise"
                value="GTPL"
                checked={franchise === "GTPL"}
                onChange={() => setFranchise("GTPL")}
                className="sr-only"
              />
              <span className="w-3 h-3 rounded-full bg-emerald-500" />
              <span className="font-medium text-emerald-400">GTPL</span>
            </label>
            <label className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 cursor-pointer transition-all
              ${franchise === "RADINET" ? "border-amber-500 bg-amber-500/10" : "border-slate-700 hover:border-slate-600"}`}>
              <input
                type="radio"
                name="franchise"
                value="RADINET"
                checked={franchise === "RADINET"}
                onChange={() => setFranchise("RADINET")}
                className="sr-only"
              />
              <span className="w-3 h-3 rounded-full bg-amber-500" />
              <span className="font-medium text-amber-400">RADINET</span>
            </label>
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">Description</label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional description"
            rows={3}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
          />
        </div>

        {/* Location Display */}
        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs font-medium text-slate-400 mb-2">Location</p>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
              <p className="text-xs text-slate-500">Latitude</p>
              <p className="font-mono text-white">{latitude.toFixed(6)}</p>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
              <p className="text-xs text-slate-500">Longitude</p>
              <p className="font-mono text-white">{longitude.toFixed(6)}</p>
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
            disabled={isLoading || !name.trim()}
            className="flex-1 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-amber-500 disabled:opacity-50"
          >
            {isLoading ? "Saving..." : isEditing ? "Update Tower" : "Save Tower"}
          </button>
        </div>
      </form>
    </div>
  );
}