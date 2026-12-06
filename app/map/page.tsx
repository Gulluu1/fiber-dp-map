"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useAuth } from "@/app/providers/AuthProvider";
import { DPForm } from "@/app/components/DPForm";
import { DPDetailPanel } from "@/app/components/DPDetailPanel";

const Map = dynamic(() => import("@/app/components/Map").then((mod) => mod.Map), {
  ssr: false,
  loading: () => (
    <div className="w-full h-full flex items-center justify-center bg-slate-900">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
    </div>
  ),
});

interface DP {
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
}

interface Cable {
  id: string;
  franchise: "GTPL" | "RADINET";
  name: string;
  core_count: number;
}

export default function MapPage() {
  const { role, isLoading: authLoading } = useAuth();
  const router = useRouter();

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!authLoading && !role) {
      router.push("/login");
    }
  }, [authLoading, role, router]);

  const isOwner = role === "owner";

  const [dps, setDps] = useState<DP[]>([]);
  const [cables, setCables] = useState<Cable[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingDp, setEditingDp] = useState<DP | null>(null);
  const [selectedDp, setSelectedDp] = useState<DP | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [addingMarker, setAddingMarker] = useState(false);

  // Map state
  const [mapCenter, setMapCenter] = useState<[number, number]>([20.5937, 78.9629]); // India center
  const [mapZoom, setMapZoom] = useState(5);

  // Generate next DP number
  const getNextDpNumber = () => {
    const maxNum = dps.reduce((max, dp) => {
      const match = dp.dp_number.match(/BALAJITELECOM(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        return Math.max(max, num);
      }
      return max;
    }, 0);
    return `BALAJITELECOM${String(maxNum + 1).padStart(3, "0")}`;
  };

  const fetchData = useCallback(async () => {
    try {
      const [dpsRes, cablesRes] = await Promise.all([
        fetch("/api/dps"),
        fetch("/api/cables"),
      ]);

      const dpsData = await dpsRes.json();
      const cablesData = await cablesRes.json();

      if (dpsData.dps) setDps(dpsData.dps);
      if (cablesData.cables) setCables(cablesData.cables);
    } catch (err) {
      setError("Failed to load data");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      fetchData();
    }
  }, [authLoading, fetchData]);

  // Auto-zoom to first DP on initial load
  useEffect(() => {
    if (!isLoading && dps.length > 0) {
      const firstDp = dps[0]; // DPs are already sorted by creation date (newest first)
      setMapCenter([firstDp.latitude, firstDp.longitude]);
      setMapZoom(17);
    }
  }, [isLoading, dps.length]);

  const handleMapClick = (lat: number, lng: number) => {
    if (!isOwner) return;
    setAddingMarker(false);
    setEditingDp(null);
    setMapCenter([lat, lng]);
    setMapZoom(16);
    setShowForm(true);
  };

  const handleAddDp = async (data: {
    dp_number: string;
    franchise: "GTPL" | "RADINET";
    cable_id: string;
    input_core_no: number;
    power_dbm: number;
    latitude: number;
    longitude: number;
  }) => {
    setIsSubmitting(true);
    setError("");

    const res = await fetch("/api/dps", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify(data),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsSubmitting(false);
      throw new Error(result.error || "Failed to add DP");
    }

    setDps((prev) => [result.dp, ...prev]);
    setShowForm(false);
    setIsSubmitting(false);
  };

  const handleEditDp = async (data: {
    dp_number: string;
    franchise: "GTPL" | "RADINET";
    cable_id: string;
    input_core_no: number;
    power_dbm: number;
    latitude: number;
    longitude: number;
  }) => {
    if (!editingDp) return;

    setIsSubmitting(true);
    setError("");

    const res = await fetch(`/api/dps/${editingDp.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify(data),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsSubmitting(false);
      throw new Error(result.error || "Failed to update DP");
    }

    setDps((prev) =>
      prev.map((dp) => (dp.id === editingDp.id ? result.dp : dp))
    );
    setEditingDp(null);
    setShowForm(false);
    setIsSubmitting(false);
  };

  const handleDeleteDp = async (id: string) => {
    if (!confirm("Are you sure you want to delete this DP?")) return;

    setIsDeleting(id);
    setError("");

    const res = await fetch(`/api/dps/${id}`, {
      method: "DELETE",
      headers: { "x-user-role": role || "" },
    });

    if (!res.ok) {
      const result = await res.json();
      setIsDeleting(null);
      setError(result.error || "Failed to delete DP");
      return;
    }

    setDps((prev) => prev.filter((dp) => dp.id !== id));
    setSelectedDp(null);
    setIsDeleting(null);
  };

  const startAddDp = () => {
    setEditingDp(null);
    setAddingMarker(true);
    setShowForm(false);
    setError("");
  };

  const startEditDp = (dp: DP) => {
    setEditingDp(dp);
    setAddingMarker(false);
    setShowForm(true);
    setSelectedDp(null);
    setError("");
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingDp(null);
    setAddingMarker(false);
    setError("");
  };

  const selectDp = (dp: DP) => {
    setSelectedDp(dp);
    setMapCenter([dp.latitude, dp.longitude]);
    setMapZoom(17);
  };

  const closeDetail = () => {
    setSelectedDp(null);
  };

  const handleMapMove = (center: [number, number], zoom: number) => {
    setMapCenter(center);
    setMapZoom(zoom);
  };

  if (authLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-slate-950">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const markers = dps.map((dp) => ({
    id: dp.id,
    position: [dp.latitude, dp.longitude] as [number, number],
    franchise: dp.franchise,
    dp_number: dp.dp_number,
    cable: dp.cable?.name || "Unknown",
    input_core_no: dp.input_core_no,
    power_dbm: dp.power_dbm,
    onClick: () => selectDp(dp),
  }));

  return (
    <div className="h-screen flex bg-slate-950">
      {/* Header with controls */}
      <div className="fixed top-0 left-0 right-0 z-30 bg-slate-950/95 backdrop-blur-sm border-b border-slate-800">
        <div className="mx-auto max-w-full px-4 sm:px-6 lg:px-8">
          <div className="flex h-16 items-center justify-between">
            <div className="flex items-center gap-4">
              <h1 className="text-xl font-bold text-white">Distribution Points Map</h1>
              <span className="hidden sm:block text-slate-500">|</span>
              <p className="text-sm text-slate-400">
                {dps.length} DP{ dps.length !== 1 ? "s" : "" }
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded-full bg-emerald-500" />
                  GTPL
                </span>
                <span className="flex items-center gap-1">
                  <span className="w-3 h-3 rounded-full bg-amber-500" />
                  RADINET
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Add DP Button - Fixed circular + button, always visible for Owner at top-right */}
      {isOwner && (
        <button
          onClick={startAddDp}
          disabled={addingMarker}
          className="fixed top-20 right-6 z-[9999] w-14 h-14 rounded-full bg-blue-600 border-4 border-white flex items-center justify-center text-white shadow-2xl shadow-blue-600/50 transition-all hover:bg-blue-500 hover:shadow-2xl hover:shadow-blue-600/60 hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950 animate-pulse"
          title={addingMarker ? "Cancel adding DP" : "Add new Distribution Point"}
          aria-label={addingMarker ? "Cancel adding DP" : "Add new Distribution Point"}
          aria-pressed={addingMarker}
          style={{ position: 'fixed', top: '80px', right: '24px', zIndex: 9999 }}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="flex-shrink-0">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="16" />
            <line x1="8" y1="12" x2="16" y2="12" />
          </svg>
        </button>
      )}

      {/* Main content: Map + Side Panel */}
      <div className="flex-1 flex relative">
        {/* Map - takes remaining space, shifts left when panel open */}
        <div className={`flex-1 relative min-w-0 transition-all duration-300 ${(showForm || selectedDp) ? 'map-with-panel' : ''}`}>
          <Map
            center={mapCenter}
            zoom={mapZoom}
            onClick={handleMapClick}
            onMoveEnd={handleMapMove}
            markers={markers}
            selectedMarkerId={selectedDp?.id || null}
            addingMarker={addingMarker}
          />

          {/* Adding marker indicator */}
          {addingMarker && isOwner && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-amber-500/90 text-slate-900 text-sm font-medium shadow-lg animate-pulse">
              Click on map to place new DP
            </div>
          )}

          {/* Loading overlay */}
          {isLoading && (
            <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center z-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          )}
        </div>

        {/* Side Panel - Form */}
        {(showForm || selectedDp) && (
          <div className="fixed inset-y-0 right-0 z-50 w-[400px] sm:w-[440px] lg:w-[480px] animate-slide-in-right">
            <div className="h-full flex flex-col bg-slate-900 border-l border-slate-800 shadow-2xl shadow-black/50">
              {/* Add/Edit DP Form */}
              {showForm && (
                <div className="flex-1 overflow-y-auto">
                  <DPForm
                    initialData={editingDp}
                    cables={cables}
                    onSubmit={editingDp ? handleEditDp : handleAddDp}
                    onCancel={cancelForm}
                    isLoading={isSubmitting}
                    nextDpNumber={getNextDpNumber()}
                    latitude={editingDp ? undefined : mapCenter[0]}
                    longitude={editingDp ? undefined : mapCenter[1]}
                  />
                </div>
              )}

              {/* DP Detail Panel */}
              {selectedDp && !showForm && (
                <div className="flex-1 overflow-y-auto">
                  <DPDetailPanel
                    dp={selectedDp}
                    onClose={closeDetail}
                    onEdit={() => {
                      if (selectedDp) startEditDp(selectedDp);
                    }}
                    onDelete={() => {
                      if (selectedDp) handleDeleteDp(selectedDp.id);
                    }}
                    isDeleting={isDeleting === selectedDp?.id}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Error toast */}
        {error && (
          <div className="fixed bottom-4 right-4 z-50 px-4 py-3 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400 text-sm shadow-lg animate-slide-up sm:right-[360px] lg:right-[440px]">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}// force rebuild Sat Dec  5 23:06:21 IST 2026
