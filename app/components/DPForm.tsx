"use client";

import { useState, useEffect, ChangeEvent } from "react";
import { useAuth } from "@/app/providers/AuthProvider";
import { OutputsManager } from "@/app/components/OutputsManager";

interface DPFormProps {
  initialData?: {
    id: string;
    dp_number: string;
    franchise: "GTPL" | "RADINET";
    cable_id: string;
    input_core_no: number;
    power_dbm: number;
    latitude: number;
    longitude: number;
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
  cables: Array<{
    id: string;
    franchise: "GTPL" | "RADINET";
    name: string;
    core_count: number;
  }>;
  onSubmit: (data: {
    dp_number: string;
    franchise: "GTPL" | "RADINET";
    cable_id: string;
    input_core_no: number;
    power_dbm: number;
    latitude: number;
    longitude: number;
  }) => Promise<void>;
  onCancel: () => void;
  isLoading: boolean;
  nextDpNumber: string;
  latitude?: number;
  longitude?: number;
}

export function DPForm({
  initialData,
  cables,
  onSubmit,
  onCancel,
  isLoading,
  nextDpNumber,
  latitude: initialLatitude = 0,
  longitude: initialLongitude = 0,
}: DPFormProps) {
  const { role } = useAuth();
  const isEditing = !!initialData;
  const isOwner = role === "owner";
  const canEditOutputs = role === "owner" || role === "engineer";

  const [dpNumber, setDpNumber] = useState("");
  const [franchise, setFranchise] = useState<"GTPL" | "RADINET">("GTPL");
  const [cableId, setCableId] = useState("");
  const [inputCoreNo, setInputCoreNo] = useState(1);
  const [powerDbm, setPowerDbm] = useState("");
  const [latitude, setLatitude] = useState(0);
  const [longitude, setLongitude] = useState(0);
  const [error, setError] = useState("");
  const [showOutputs, setShowOutputs] = useState(false);

  // Normalize franchise to handle case sensitivity
  const normalizedFranchise = franchise.toUpperCase();
  const filteredCables = cables.filter((c) => c.franchise.toUpperCase() === normalizedFranchise);

  useEffect(() => {
    if (initialData) {
      setDpNumber(initialData.dp_number);
      setFranchise(initialData.franchise);
      setCableId(initialData.cable_id);
      setInputCoreNo(initialData.input_core_no);
      setPowerDbm(initialData.power_dbm.toString());
      setLatitude(initialData.latitude);
      setLongitude(initialData.longitude);
    } else {
      setDpNumber(nextDpNumber);
      setFranchise("GTPL");
      setCableId("");
      setInputCoreNo(1);
      setPowerDbm("");
      setLatitude(initialLatitude);
      setLongitude(initialLongitude);
    }
    setError("");
  }, [initialData, nextDpNumber, initialLatitude, initialLongitude]);

  useEffect(() => {
    if (filteredCables.length > 0) {
      // Select first cable if none selected, or if current selection not in filtered list
      if (!cableId || !filteredCables.some((c) => c.id === cableId)) {
        setCableId(filteredCables[0].id);
      }
    } else {
      setCableId("");
    }
  }, [filteredCables, cableId]);

  useEffect(() => {
    if (cableId) {
      const cable = cables.find((c) => c.id === cableId);
      if (cable && inputCoreNo > cable.core_count) {
        setInputCoreNo(1);
      }
    }
  }, [cableId, cables, inputCoreNo]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (!dpNumber.trim()) {
      setError("DP number is required");
      return;
    }

    if (!cableId) {
      setError("Please select a cable");
      return;
    }

    const selectedCable = cables.find((c) => c.id === cableId);
    if (selectedCable && selectedCable.franchise !== franchise) {
      setError(`${franchise} DP cannot be connected to ${selectedCable.franchise} cable`);
      return;
    }

    if (inputCoreNo < 1) {
      setError("Input core number must be at least 1");
      return;
    }

    if (selectedCable && inputCoreNo > selectedCable.core_count) {
      setError(`Input core number cannot exceed cable core count (${selectedCable.core_count})`);
      return;
    }

    if (!powerDbm) {
      setError("Power (dBm) is required");
      return;
    }

    const power = parseFloat(powerDbm);
    if (isNaN(power)) {
      setError("Invalid power value");
      return;
    }

    try {
      await onSubmit({
        dp_number: dpNumber.trim(),
        franchise,
        cable_id: cableId,
        input_core_no: inputCoreNo,
        power_dbm: power,
        latitude,
        longitude,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save DP");
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 shadow-lg shadow-black/20 max-w-md w-full max-h-[90vh] flex flex-col">
      <div className="flex items-center justify-between mb-6 flex-shrink-0">
        <h2 className="text-xl font-semibold text-white">
          {isEditing ? "Edit DP" : "Add New DP"}
        </h2>
        <button
          onClick={onCancel}
          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          aria-label="Close"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 text-sm flex-shrink-0" role="alert">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        <form id="dp-form" onSubmit={handleSubmit} className="space-y-5 pr-2">
          <div>
            <label htmlFor="dpNumber" className="block text-sm font-medium text-slate-300 mb-2">
              DP Number
            </label>
            <input
              id="dpNumber"
              type="text"
              value={dpNumber}
              onChange={(e) => setDpNumber(e.target.value)}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="e.g., BALAJITELECOM001"
              disabled={isEditing}
            />
          </div>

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
            <label htmlFor="cableId" className="block text-sm font-medium text-slate-300 mb-2">
              Cable
            </label>
            <select
              id="cableId"
              value={cableId}
              onChange={(e) => setCableId(e.target.value)}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              disabled={cables.length === 0 || filteredCables.length === 0}
            >
              {cables.length === 0 ? (
                <option value="" disabled>
                  Loading cables...
                </option>
              ) : filteredCables.length === 0 ? (
                <option value="" disabled>
                  No cables available for {franchise}
                </option>
              ) : (
                filteredCables.map((cable) => (
                  <option key={cable.id} value={cable.id}>
                    {cable.name} ({cable.core_count} cores)
                  </option>
                ))
              )}
            </select>
            {cables.length === 0 ? (
              <p className="mt-1 text-sm text-slate-500">Loading cables from server...</p>
            ) : filteredCables.length === 0 && (
              <p className="mt-1 text-sm text-amber-400">
                Create a {franchise} cable first
              </p>
            )}
          </div>

          <div>
            <label htmlFor="inputCoreNo" className="block text-sm font-medium text-slate-300 mb-2">
              Input Core Number
            </label>
            <div className="flex items-center gap-4">
              <input
                id="inputCoreNo"
                type="number"
                min="1"
                max={filteredCables.find((c) => c.id === cableId)?.core_count || 288}
                value={inputCoreNo}
                onChange={(e) => setInputCoreNo(parseInt(e.target.value) || 1)}
                className="w-24 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              {cableId && (
                <span className="text-sm text-slate-400">
                  (1 - {filteredCables.find((c) => c.id === cableId)?.core_count || 288})
                </span>
              )}
            </div>
          </div>

          <div>
            <label htmlFor="powerDbm" className="block text-sm font-medium text-slate-300 mb-2">
              Input Power (dBm)
            </label>
            <input
              id="powerDbm"
              type="number"
              step="0.1"
              value={powerDbm}
              onChange={(e) => setPowerDbm(e.target.value)}
              className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-white placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              placeholder="e.g., -15.5"
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="latitude" className="block text-sm font-medium text-slate-300 mb-2">
                Latitude
              </label>
              <input
                id="latitude"
                type="number"
                step="0.000001"
                value={latitude}
                onChange={(e) => setLatitude(parseFloat(e.target.value) || 0)}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                readOnly
              />
            </div>
            <div>
              <label htmlFor="longitude" className="block text-sm font-medium text-slate-300 mb-2">
                Longitude
              </label>
              <input
                id="longitude"
                type="number"
                step="0.000001"
                value={longitude}
                onChange={(e) => setLongitude(parseFloat(e.target.value) || 0)}
                className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-white focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                readOnly
              />
            </div>
          </div>

          <p className="text-xs text-slate-500 text-center">
            Click on map to set location
          </p>

          {/* Outputs Section for Editing */}
          {isEditing && initialData && canEditOutputs && (
            <div className="border-t border-slate-800 pt-6 mt-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-white">Splitter Outputs</h3>
                <button
                  type="button"
                  onClick={() => setShowOutputs(!showOutputs)}
                  className="text-sm text-blue-400 hover:text-blue-300 font-medium"
                >
                  {showOutputs ? "Hide" : "Manage"} Outputs
                </button>
              </div>

              {showOutputs && (
                <OutputsManager
                  dpId={initialData.id}
                  initialOutputs={initialData.outputs}
                  onOutputsChange={() => {}}
                />
              )}
            </div>
          )}

          <div className="flex gap-3 pt-4 border-t border-slate-800 mt-4">
            <button
              type="submit"
              disabled={isLoading || filteredCables.length === 0}
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isLoading ? "Saving..." : isEditing ? "Update DP" : "Add DP"}
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}