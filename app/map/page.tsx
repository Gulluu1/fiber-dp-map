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

interface Tower {
  id: string;
  franchise: "GTPL" | "RADINET";
  name: string;
  latitude: number;
  longitude: number;
  description: string | null;
  created_at: string;
}

interface CableRoute {
  id: string;
  franchise: "GTPL" | "RADINET";
  cable_id: string;
  cableName: string;
  source_type: "tower" | "dp";
  source_id: string;
  target_type: "dp";
  target_id: string;
  route_geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
  length_meters: number;
  created_at: string;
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
  const [towers, setTowers] = useState<Tower[]>([]);
  const [cableRoutes, setCableRoutes] = useState<CableRoute[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingDp, setEditingDp] = useState<DP | null>(null);
  const [selectedDp, setSelectedDp] = useState<DP | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<CableRoute | null>(null);
  const [selectedTower, setSelectedTower] = useState<Tower | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [addingMarker, setAddingMarker] = useState(false);
  const [settingTower, setSettingTower] = useState(false);
  const [pendingTowerLocation, setPendingTowerLocation] = useState<[number, number] | null>(null);
  const [showTowerForm, setShowTowerForm] = useState(false);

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
      const [dpsRes, cablesRes, towersRes, routesRes] = await Promise.all([
        fetch("/api/dps"),
        fetch("/api/cables"),
        fetch("/api/towers"),
        fetch("/api/cable-routes"),
      ]);

      const dpsData = await dpsRes.json();
      const cablesData = await cablesRes.json();
      const towersData = await towersRes.json();
      const routesData = await routesRes.json();

      if (dpsData.dps) setDps(dpsData.dps);
      if (cablesData.cables) setCables(cablesData.cables);
      if (towersData.towers) setTowers(towersData.towers);
      if (routesData.routes) {
        const routesWithCableName = routesData.routes.map((r: CableRoute) => ({
          ...r,
          cableName: cables.find(c => c.id === r.cable_id)?.name || "Unknown Cable",
        }));
        setCableRoutes(routesWithCableName);
      }
    } catch (err) {
      setError("Failed to load data");
    } finally {
      setIsLoading(false);
    }
  }, [cables]);

  useEffect(() => {
    if (!authLoading) {
      fetchData();
    }
  }, [authLoading, fetchData]);

  // Auto-zoom to first DP on initial load
  useEffect(() => {
    if (!isLoading && dps.length > 0) {
      const firstDp = dps[0];
      setMapCenter([firstDp.latitude, firstDp.longitude]);
      setMapZoom(17);
    }
  }, [isLoading, dps.length]);

  const handleMapClick = (lat: number, lng: number) => {
    if (!isOwner) return;
    if (settingTower) {
      setSettingTower(false);
      // Set pending location and show tower form
      setPendingTowerLocation([lat, lng]);
      setShowTowerForm(true);
    } else if (addingMarker) {
      setAddingMarker(false);
      setEditingDp(null);
      setMapCenter([lat, lng]);
      setMapZoom(16);
      setShowForm(true);
    }
  };

  const handleSaveTower = async (data: {
    name: string;
    franchise: "GTPL" | "RADINET";
    description: string;
  }) => {
    if (!pendingTowerLocation) return;

    setIsSubmitting(true);
    setError("");

    const res = await fetch("/api/towers", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify({
        franchise: data.franchise,
        name: data.name,
        latitude: pendingTowerLocation[0],
        longitude: pendingTowerLocation[1],
        description: data.description,
      }),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsSubmitting(false);
      setError(result.error || "Failed to create tower");
      return;
    }

    setTowers((prev) => [...prev, result.tower]);
    setPendingTowerLocation(null);
    setShowTowerForm(false);
    setIsSubmitting(false);
  };

  const cancelTowerForm = () => {
    setPendingTowerLocation(null);
    setShowTowerForm(false);
    setSettingTower(false);
    setError("");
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
    setSettingTower(false);
    setError("");
  };

  const startSetTower = () => {
    setSettingTower(true);
    setAddingMarker(false);
    setShowForm(false);
    setError("");
  };

  const startEditDp = (dp: DP) => {
    setEditingDp(dp);
    setAddingMarker(false);
    setSettingTower(false);
    setShowForm(true);
    setSelectedDp(null);
    setSelectedRoute(null);
    setSelectedTower(null);
    setError("");
  };

  const cancelForm = () => {
    setShowForm(false);
    setEditingDp(null);
    setAddingMarker(false);
    setSettingTower(false);
    setError("");
  };

  const selectDp = (dp: DP) => {
    setSelectedDp(dp);
    setSelectedRoute(null);
    setSelectedTower(null);
    setMapCenter([dp.latitude, dp.longitude]);
    setMapZoom(17);
  };

  const selectRoute = (route: CableRoute) => {
    setSelectedRoute(route);
    setSelectedDp(null);
    setSelectedTower(null);
    // Zoom to route bounds
    if (route.route_geometry.coordinates.length > 0) {
      const coords = route.route_geometry.coordinates;
      const lats = coords.map(([_, lat]) => lat);
      const lngs = coords.map(([lng, _]) => lng);
      const center: [number, number] = [
        (Math.max(...lats) + Math.min(...lats)) / 2,
        (Math.max(...lngs) + Math.min(...lngs)) / 2,
      ];
      setMapCenter(center);
      setMapZoom(16);
    }
  };

  const selectTower = (tower: Tower) => {
    setSelectedTower(tower);
    setSelectedDp(null);
    setSelectedRoute(null);
    setMapCenter([tower.latitude, tower.longitude]);
    setMapZoom(17);
  };

  const closeDetail = () => {
    setSelectedDp(null);
    setSelectedRoute(null);
    setSelectedTower(null);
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

  const towerMarkers = towers.map((tower) => ({
    id: tower.id,
    position: [tower.latitude, tower.longitude] as [number, number],
    franchise: tower.franchise,
    name: tower.name,
  }));

  const routeData = cableRoutes.map((route) => ({
    id: route.id,
    franchise: route.franchise,
    cableName: route.cableName,
    coordinates: route.route_geometry.coordinates,
    lengthMeters: route.length_meters,
    sourceType: route.source_type,
    sourceId: route.source_id,
    targetId: route.target_id,
  }));

  return (
    <div className="h-screen flex bg-slate-950">
      {/* Add DP Button - Fixed circular + button, always visible for Owner at top-right */}
      {isOwner && (
        <div className="fixed top-20 right-6 z-[9999] flex flex-col items-end gap-2" style={{ position: 'fixed', top: '80px', right: '24px', zIndex: 9999 }}>
          <button
            onClick={startAddDp}
            disabled={addingMarker || settingTower}
            className="w-14 h-14 rounded-full bg-blue-600 border-4 border-white flex items-center justify-center text-white shadow-2xl shadow-blue-600/50 transition-all hover:bg-blue-500 hover:shadow-2xl hover:shadow-blue-600/60 hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950 animate-pulse"
            title={addingMarker ? "Cancel adding DP" : "Add new Distribution Point"}
            aria-label={addingMarker ? "Cancel adding DP" : "Add new Distribution Point"}
            aria-pressed={addingMarker}
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="flex-shrink-0">
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="8" x2="12" y2="16" />
              <line x1="8" y1="12" x2="16" y2="12" />
            </svg>
          </button>

          {/* Set Tower Button - Visible for Owner in toolbar */}
          <button
            onClick={startSetTower}
            disabled={addingMarker || settingTower}
            className="w-14 h-14 rounded-full bg-amber-600 border-4 border-white flex items-center justify-center text-white shadow-2xl shadow-amber-600/50 transition-all hover:bg-amber-500 hover:shadow-2xl hover:shadow-amber-600/60 hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950 animate-pulse"
            title={settingTower ? "Cancel setting Tower" : "Set Tower / Main Point"}
            aria-label={settingTower ? "Cancel setting Tower" : "Set Tower / Main Point"}
            aria-pressed={settingTower}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="flex-shrink-0">
              <path d="M12 2L4 8v12h16V8L12 2z"/>
              <path d="M4 16h16"/>
              <path d="M8 12v8"/>
              <path d="M16 12v8"/>
            </svg>
          </button>
        </div>
      )}

      {/* Main content: Map + Side Panel */}
      <div className="flex-1 flex relative">
        {/* Map - takes remaining space, shifts left when panel open */}
        <div className={`flex-1 relative min-w-0 transition-all duration-300 ${(showForm || showTowerForm || selectedDp || selectedRoute || selectedTower) ? 'map-with-panel' : ''}`}>
          <Map
            center={mapCenter}
            zoom={mapZoom}
            onClick={handleMapClick}
            onMoveEnd={handleMapMove}
            markers={markers}
            selectedMarkerId={selectedDp?.id || null}
            addingMarker={addingMarker}
            towers={towerMarkers}
            cableRoutes={routeData}
            onCableRouteClick={selectRoute}
            onTowerClick={selectTower}
            settingTower={settingTower}
            role={role}
          />

          {/* Adding marker indicator */}
          {(addingMarker || settingTower) && isOwner && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-amber-500/90 text-slate-900 text-sm font-medium shadow-lg animate-pulse">
              {settingTower ? "Click on map to set Tower location" : "Click on map to place new DP"}
            </div>
          )}

          {/* Loading overlay */}
          {isLoading && (
            <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center z-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          )}
        </div>

        {/* Side Panel - Form / Detail / Route / Tower */}
        {(showForm || showTowerForm || selectedDp || selectedRoute || selectedTower) && (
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

              {/* Add Tower Form */}
              {showTowerForm && pendingTowerLocation && (
                <div className="flex-1 overflow-y-auto">
                  <TowerForm
                    latitude={pendingTowerLocation[0]}
                    longitude={pendingTowerLocation[1]}
                    onSubmit={handleSaveTower}
                    onCancel={cancelTowerForm}
                    isLoading={isSubmitting}
                  />
                </div>
              )}

              {/* DP Detail Panel */}
              {selectedDp && !showForm && !selectedRoute && !selectedTower && (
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

              {/* Cable Route Detail Panel */}
              {selectedRoute && !showForm && !selectedDp && !selectedTower && (
                <div className="flex-1 overflow-y-auto">
                  <RouteDetailPanel
                    route={selectedRoute}
                    onClose={closeDetail}
                    cables={cables}
                    towers={towers}
                    dps={dps}
                    onEdit={() => {}}
                    onDelete={() => {}}
                  />
                </div>
              )}

              {/* Tower Detail Panel */}
              {selectedTower && !showForm && !selectedDp && !selectedRoute && (
                <div className="flex-1 overflow-y-auto">
                  <TowerDetailPanel
                    tower={selectedTower}
                    onClose={closeDetail}
                    onEdit={() => {}}
                    onDelete={() => {}}
                    isOwner={isOwner}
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
}

// Route Detail Panel Component
interface RouteDetailPanelProps {
  route: CableRoute;
  onClose: () => void;
  cables: Cable[];
  towers: Tower[];
  dps: DP[];
  onEdit: () => void;
  onDelete: () => void;
}

function RouteDetailPanel({ route, onClose, cables, towers, dps }: RouteDetailPanelProps) {
  const sourceTower = route.source_type === "tower"
    ? towers.find(t => t.id === route.source_id)
    : null;
  const sourceDp = route.source_type === "dp"
    ? dps.find(d => d.id === route.source_id)
    : null;
  const targetDp = dps.find(d => d.id === route.target_id);
  const cable = cables.find(c => c.id === route.cable_id);

  return (
    <div className="flex-1 flex flex-col min-w-0 animate-slide-in-right">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`px-2 py-1 rounded text-xs font-semibold shrink-0 ${
            route.franchise === "GTPL"
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
              : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
          }`}>
            {route.franchise}
          </span>
          <h3 className="text-lg font-semibold text-white truncate">Cable Route</h3>
        </div>
        <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0" aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <DetailItem label="Cable" value={cable?.name || "Unknown"} />
          <DetailItem label="Length" value={`${route.length_meters} m`} />
          <DetailItem label="From" value={route.source_type === "tower" ? `Tower: ${sourceTower?.name || route.source_id}` : `DP: ${sourceDp?.dp_number || route.source_id}`} />
          <DetailItem label="To" value={targetDp ? `DP: ${targetDp.dp_number}` : route.target_id} />
        </div>

        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs font-medium text-slate-400 mb-2">Route Coordinates</p>
          <div className="bg-slate-800/50 rounded-lg p-3 max-h-40 overflow-y-auto font-mono text-xs text-slate-300">
            {route.route_geometry.coordinates.map(([lng, lat], i) => (
              <div key={i} className="flex gap-2">
                <span className="text-slate-500">{i + 1}.</span>
                <span>[{lat.toFixed(6)}, {lng.toFixed(6)}]</span>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-500">
            Created: {new Date(route.created_at).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3 p-4 border-t border-slate-800 bg-slate-900/50 flex-shrink-0">
        <button onClick={onClose} className="flex-1 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white">
          Close
        </button>
      </div>
    </div>
  );
}

// Tower Detail Panel Component
interface TowerDetailPanelProps {
  tower: Tower;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  isOwner: boolean;
}

function TowerDetailPanel({ tower, onClose, onEdit, onDelete, isOwner }: TowerDetailPanelProps) {
  return (
    <div className="flex-1 flex flex-col min-w-0 animate-slide-in-right">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`px-2 py-1 rounded text-xs font-semibold shrink-0 ${
            tower.franchise === "GTPL"
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
              : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
          }`}>
            {tower.franchise}
          </span>
          <h3 className="text-lg font-semibold text-white truncate">{tower.name}</h3>
        </div>
        <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0" aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <DetailItem label="Latitude" value={tower.latitude.toFixed(6)} />
          <DetailItem label="Longitude" value={tower.longitude.toFixed(6)} />
        </div>

        {tower.description && (
          <div className="border-t border-slate-800 pt-4">
            <p className="text-xs font-medium text-slate-400 mb-2">Description</p>
            <p className="text-sm text-slate-300">{tower.description}</p>
          </div>
        )}

        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-500">
            Created: {new Date(tower.created_at).toLocaleString()}
          </p>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-3 p-4 border-t border-slate-800 bg-slate-900/50 flex-shrink-0">
        {isOwner && (
          <button onClick={onEdit} className="flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500">
            Edit Tower
          </button>
        )}
        {isOwner && (
          <button onClick={onDelete} className="flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500">
            Delete Tower
          </button>
        )}
        {!isOwner && (
          <button onClick={onClose} className="w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white">
            Close
          </button>
        )}
      </div>
    </div>
  );
}

function DetailItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700 min-w-0">
      <p className="text-xs text-slate-500 uppercase tracking-wide">{label}</p>
      <p className="text-sm font-medium text-white truncate">{value}</p>
    </div>
  );
}

interface TowerFormProps {
  latitude: number;
  longitude: number;
  onSubmit: (data: { name: string; franchise: "GTPL" | "RADINET"; description: string }) => void;
  onCancel: () => void;
  isLoading: boolean;
}

function TowerForm({ latitude, longitude, onSubmit, onCancel, isLoading }: TowerFormProps) {
  const [name, setName] = useState("");
  const [franchise, setFranchise] = useState<"GTPL" | "RADINET">("GTPL");
  const [description, setDescription] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSubmit({ name: name.trim(), franchise, description: description.trim() });
  };

  return (
    <div className="flex-1 flex flex-col animate-slide-in-right">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <h3 className="text-lg font-semibold text-white">Add Tower / Main Point</h3>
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
            <label className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 cursor-pointer transition-all
              {franchise === 'GTPL' ? 'border-emerald-500 bg-emerald-500/10' : 'border-slate-700 hover:border-slate-600'}">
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
            <label className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border-2 cursor-pointer transition-all
              {franchise === 'RADINET' ? 'border-amber-500 bg-amber-500/10' : 'border-slate-700 hover:border-slate-600'}">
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
            {isLoading ? "Saving..." : "Save Tower"}
          </button>
        </div>
      </form>
    </div>
  );
}