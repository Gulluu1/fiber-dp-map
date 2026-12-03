"use client";

import { useState, useEffect, ChangeEvent } from "react";
import { useAuth } from "@/app/providers/AuthProvider";

interface CableFormProps {
  initialData?: {
    id: string;
    franchise: "GTPL" | "RADINET";
    name: string;
    core_count: number;
  } | null;
  onSubmit: (data: { franchise: "GTPL" | "RADINET"; name: string; core_count: number }) => Promise<void>;
  onCancel: () => void;
  isLoading: boolean;
  coreSizeOptions: number[];
}

export function CableForm({
  initialData,
  onSubmit,
  onCancel,
  isLoading,
  coreSizeOptions,
}: CableFormProps) {
  const { role } = useAuth();
  const isEditing = !!initialData;
  const isOwner = role === "owner";

  const [franchise, setFranchise] = useState<"GTPL" | "RADINET">("GTPL");
  const [name, setName] = useState("");
  const [coreCount, setCoreCount] = useState(12);
  const [customCoreCount, setCustomCoreCount] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (initialData) {
      setFranchise(initialData.franchise);
      setName(initialData.name);
      setCoreCount(initialData.core_count);
      setCustomCoreCount("");
    } else {
      setFranchise("GTPL");
      setName("");
      setCoreCount(12);
      setCustomCoreCount("");
    }
    setError("");
  }, [initialData]);

  const handleCoreSizeClick = (size: number) => {
    setCoreCount(size);
    setCustomCoreCount("");
  };

  const handleCustomChange = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setCustomCoreCount(value);
    if (value) {
      const num = parseInt(value, 10);
      if (!isNaN(num) && num >= 1 && num <= 288) {
        setCoreCount(num);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError("Name is required");
      return;
    }

    if (coreCount < 1 || coreCount > 288) {
      setError("Core count must be between 1 and 288");
      return;
    }

    try {
      await onSubmit({ franchise, name: name.trim(), core_count: coreCount });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save cable");
    }
  };

  if (!isOwner && isEditing) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6">
        <p className="text-slate-400 text-center">
          Only Owner can edit cables. Please log in as Owner to make changes.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20">
      <h2 className="text-xl font-semibold text-white mb-6">
        {isEditing ? "Edit Cable" : "Add New Cable"}
      </h2>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 text-sm" role="alert">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            Franchise
          </label>
          <div className="flex gap-4">
            {["GTPL", "RADINET"].map((f) => (
              <label
                key={f}
                className={`flex-1 flex items-center justify-center gap-2 rounded-lg border-2 px-4 py-3 cursor-pointer transition-all ${
                  franchise === f
                    ? "border-blue-500 bg-blue-500/10 text-blue-400"
                    : "border-slate-700 text-slate-300 hover:border-slate-600"
                }`}
              >
                <input
                  type="radio"
                  name="franchise"
                  value={f}
                  checked={franchise === f}
                  onChange={() => setFranchise(f as "GTPL" | "RADINET")}
                  className="sr-only"
                />
                <span className="font-medium">{f}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="name" className="block text-sm font-medium text-slate-300 mb-2">
            Cable Name
          </label>
          <input
            id="name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="e.g., Main backbone cable"
            disabled={isEditing}
          />
          {isEditing && (
            <p className="mt-1 text-xs text-slate-500">Franchise and name cannot be changed after creation</p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-slate-300 mb-2">
            Core Count
          </label>

          <div className="flex flex-wrap gap-2 mb-3">
            {coreSizeOptions.map((size) => (
              <button
                key={size}
                type="button"
                onClick={() => handleCoreSizeClick(size)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                  coreCount === size
                    ? "bg-blue-600 text-white"
                    : "bg-slate-800 text-slate-300 hover:bg-slate-700"
                }`}
              >
                {size}
              </button>
            ))}
          </div>

          <div>
            <label htmlFor="customCoreCount" className="block text-sm font-medium text-slate-300 mb-2">
              Or enter custom (1-288)
            </label>
            <input
              id="customCoreCount"
              type="number"
              min="1"
              max="288"
              value={customCoreCount}
              onChange={handleCustomChange}
              className="w-full max-w-xs rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="Custom core count"
            />
          </div>

          <p className="mt-2 text-sm text-slate-500">
            Selected: <span className="font-mono text-white">{coreCount}</span> cores
            {isEditing && coreCount !== initialData?.core_count && (
              <span className="ml-2 text-amber-400">
                (cores will be auto-added/removed)
              </span>
            )}
          </p>
        </div>

        <div className="flex gap-4 pt-4">
          <button
            type="submit"
            disabled={isLoading}
            className="flex-1 rounded-lg bg-blue-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isLoading ? "Saving..." : isEditing ? "Update Cable" : "Add Cable"}
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-6 py-3 text-base font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}