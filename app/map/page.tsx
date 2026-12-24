"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import L from "leaflet";
import { useAuth } from "@/app/providers/AuthProvider";
import { DPForm } from "@/app/components/DPForm";
import { DPDetailPanel } from "@/app/components/DPDetailPanel";
import { TowerForm } from "@/app/components/TowerForm";
import { CableRouteForm } from "@/app/components/CableRouteForm";
import { CustomerForm, type CustomerFormData } from "@/app/components/CustomerForm";
import { CustomerDetailPanel } from "@/app/components/CustomerDetailPanel";
import { PhotoSection } from "@/app/components/PhotoSection";
import { customerRouteLatLngs, formatCustomerExpiry, routeLengthMeters, type Customer } from "@/lib/customer";
import { dpOutputHisaab } from "@/lib/hisaab";
import { coreColourInfo, mapPointLabel, type MapPoint } from "@/lib/map-point";
import { MapPointPanel } from "@/app/components/MapPointPanel";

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
    core_number?: number;
  };
  core_number?: number | null;
  length_meters: number;
  created_at: string;
}

interface MapSearchResult {
  key: string;
  kind: "dp" | "tower" | "cable" | "customer";
  title: string;
  subtitle: string;
  dp?: DP;
  tower?: Tower;
  cable?: Cable;
  customer?: Customer;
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
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customersTableMissing, setCustomersTableMissing] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [addingCustomer, setAddingCustomer] = useState(false);
  const [pendingCustomerLocation, setPendingCustomerLocation] = useState<[number, number] | null>(null);
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [showCustomerLines, setShowCustomerLines] = useState(true);
  // Pole / Joint point
  const [mapPoints, setMapPoints] = useState<MapPoint[]>([]);
  const [mapPointsTableMissing, setMapPointsTableMissing] = useState(false);
  const [addingMapPoint, setAddingMapPoint] = useState(false);
  const [pendingMapPointLocation, setPendingMapPointLocation] = useState<[number, number] | null>(null);
  const [selectedMapPoint, setSelectedMapPoint] = useState<MapPoint | null>(null);
  // Customer cable line draw/edit/extend draft (DP se ghar tak ke points [lat, lng]).
  const [customerRouteDraft, setCustomerRouteDraft] = useState<{
    customerId: string;
    mode: "draw" | "edit" | "extend";
    coordinates: [number, number][];
    history: [number, number][][];
  } | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingDp, setEditingDp] = useState<DP | null>(null);
  const [selectedDp, setSelectedDp] = useState<DP | null>(null);
  const [selectedRoute, setSelectedRoute] = useState<CableRoute | null>(null);
  const [selectedTower, setSelectedTower] = useState<Tower | null>(null);
  const [editingTower, setEditingTower] = useState<Tower | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    kind: "route" | "dp" | "tower" | "customer" | "customer-route" | "map-point";
    id: string;
    title: string;
    details: string[];
    warning: string;
  } | null>(null);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [addingMarker, setAddingMarker] = useState(false);
  const [settingTower, setSettingTower] = useState(false);
  const [pendingTowerLocation, setPendingTowerLocation] = useState<[number, number] | null>(null);
  const [showTowerForm, setShowTowerForm] = useState(false);

  // Cable route drawing state
  const [drawingCableRoute, setDrawingCableRoute] = useState(false);
  const [cableRouteSource, setCableRouteSource] = useState<{ type: "tower" | "dp"; id: string; position: [number, number]; franchise: "GTPL" | "RADINET" } | null>(null);
  const [cableRoutePoints, setCableRoutePoints] = useState<[number, number][]>([]);
  const [cableRouteTargetDpId, setCableRouteTargetDpId] = useState<string | null>(null);
  const [showCableRouteForm, setShowCableRouteForm] = useState(false);
  const [cableRouteFormData, setCableRouteFormData] = useState<{ cableId: string; coreNumber: number } | null>(null);

  // Cable route editing state
  const [editingRouteId, setEditingRouteId] = useState<string | null>(null);
  const [editingRouteCoords, setEditingRouteCoords] = useState<[number, number][] | null>(null);
  const [editingRoute, setEditingRoute] = useState<CableRoute | null>(null);
  const [editRouteFormData, setEditRouteFormData] = useState<{ cableId: string; coreNumber: number } | null>(null);
  const [routeEditMode, setRouteEditMode] = useState<"edit" | "extend" | null>(null);
  const [extendRouteEnd, setExtendRouteEnd] = useState<"source" | "target" | null>(null);
  const [routeEditHistory, setRouteEditHistory] = useState<[number, number][][]>([]);

  // Measure tool state
  const [measuring, setMeasuring] = useState(false);
  const [measurePoints, setMeasurePoints] = useState<[number, number][]>([]);
  const [measurePointLabels, setMeasurePointLabels] = useState<Array<{ name: string; type: "tower" | "dp" | "road" | "customer" | "pole" | "joint" }>>([]);
  const [measureSegments, setMeasureSegments] = useState<number[]>([]);
  const [totalMeasureLength, setTotalMeasureLength] = useState(0);
  const [showMeasureSaveForm, setShowMeasureSaveForm] = useState(false);
  const [measureFormData, setMeasureFormData] = useState<{ sourceType: "tower" | "dp"; sourceId: string; targetType: "tower" | "dp"; targetId: string; cableId: string; coreNumber: number } | null>(null);
  // Hover jaankari map point ke upar nahi, fixed right side card mein dikhti hai.
  const [hoverInfo, setHoverInfo] = useState<{ kind: "dp" | "tower" | "route" | "customer" | "map-point"; id: string } | null>(null);
  // DP/Tower par right-click menu: Measure from here + View Info.
  const [markerMenu, setMarkerMenu] = useState<{ kind: "dp" | "tower" | "customer" | "map-point"; id: string; x: number; y: number } | null>(null);
  const [mapSearch, setMapSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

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

  // Haversine distance calculation
  const haversineDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371000; // Earth radius in meters
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  };

  const calculateSegmentLengths = (points: [number, number][]): number[] => {
    const segments: number[] = [];
    for (let i = 1; i < points.length; i++) {
      const [lon1, lat1] = points[i - 1];
      const [lon2, lat2] = points[i];
      segments.push(haversineDistance(lat1, lon1, lat2, lon2));
    }
    return segments;
  };

  const calculateTotalLength = (segments: number[]): number => {
    return Math.round(segments.reduce((sum, len) => sum + len, 0));
  };

  const fetchData = useCallback(async () => {
    if (!role) return;
    try {
      const [dpsRes, cablesRes, towersRes, routesRes, customersRes, mapPointsRes] = await Promise.all([
        fetch("/api/dps", { headers: { "x-user-role": role || "" } }),
        fetch("/api/cables", { headers: { "x-user-role": role || "" } }),
        fetch("/api/towers", { headers: { "x-user-role": role || "" } }),
        fetch("/api/cable-routes", { headers: { "x-user-role": role || "" } }),
        fetch("/api/customers", { headers: { "x-user-role": role || "" } }),
        fetch("/api/map-points", { headers: { "x-user-role": role || "" } }),
      ]);

      const dpsData = await dpsRes.json();
      const cablesData = await cablesRes.json();
      const towersData = await towersRes.json();
      const routesData = await routesRes.json();
      const customersData = await customersRes.json().catch(() => ({}));
      const mapPointsData = await mapPointsRes.json().catch(() => ({}));
      if (mapPointsData.points) setMapPoints(mapPointsData.points);
      setMapPointsTableMissing(!!mapPointsData.tableMissing);

      if (dpsData.dps) setDps(dpsData.dps);
      if (cablesData.cables) setCables(cablesData.cables);
      if (towersData.towers) setTowers(towersData.towers);
      if (customersData.customers) setCustomers(customersData.customers);
      setCustomersTableMissing(!!customersData.tableMissing);
      if (routesData.routes) {
        const routesWithCableName = routesData.routes.map((r: CableRoute) => ({
          ...r,
          cableName: cablesData.cables?.find((c: Cable) => c.id === r.cable_id)?.name || r.cableName || "Unknown Cable",
        }));
        setCableRoutes(routesWithCableName);
      }
    } catch (err) {
      setError("Failed to load data");
    } finally {
      setIsLoading(false);
    }
  }, [role]);

  useEffect(() => {
    if (!authLoading) {
      fetchData();
    }
  }, [authLoading, fetchData]);

  // Net wapas aate hi taaza data le aao (offline mein aakhri jaankari dikhti hai).
  useEffect(() => {
    const handleOnline = () => {
      void fetchData();
    };
    window.addEventListener("balaji-online", handleOnline);
    return () => window.removeEventListener("balaji-online", handleOnline);
  }, [fetchData]);

  // Auto-zoom to first DP on initial load
  useEffect(() => {
    if (!isLoading && dps.length > 0) {
      const firstDp = dps[0];
      setMapCenter([firstDp.latitude, firstDp.longitude]);
      setMapZoom(17);
    }
  }, [isLoading, dps.length]);

  const handleMapClick = (lat: number, lng: number) => {
    // Customer cable line draw/extend: map click se road/pole wala point
    // ghar wale sire se pehle judta hai. Edit mein point kheenchna/line click hai.
    if (customerRouteDraft && isOwner) {
      if (customerRouteDraft.mode !== "edit") {
        setCustomerRouteDraft((prev) => {
          if (!prev) return prev;
          const coords = [...prev.coordinates];
          coords.splice(coords.length - 1, 0, [lat, lng]);
          return { ...prev, coordinates: coords, history: [...prev.history, prev.coordinates] };
        });
      }
      return;
    }
    if (addingMapPoint) {
      setAddingMapPoint(false);
      setSelectedMapPoint(null);
      setPendingMapPointLocation([lat, lng]);
      return;
    }
    if (addingCustomer) {
      setAddingCustomer(false);
      setEditingCustomer(null);
      setPendingCustomerLocation([lat, lng]);
      setShowCustomerForm(true);
      return;
    }
    if (!isOwner) return;
    if (editingRouteId && routeEditMode === "extend") {
      handleExtendRouteMapClick(lat, lng);
    } else if (editingRouteId) {
      return;
    } else if (measuring) {
      handleMeasureMapClick(lat, lng);
    } else if (drawingCableRoute && !showCableRouteForm) {
      handleCableRouteMapClick(lat, lng);
    } else if (settingTower) {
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
    id?: string;
  }) => {
    setIsSubmitting(true);
    setError("");

    const isEditing = !!data.id;
    const method = isEditing ? "PUT" : "POST";
    const url = isEditing ? `/api/towers?id=${data.id}` : "/api/towers";

    const body: any = {
      franchise: data.franchise,
      name: data.name,
      description: data.description,
    };

    if (!isEditing && pendingTowerLocation) {
      body.latitude = pendingTowerLocation[0];
      body.longitude = pendingTowerLocation[1];
    }

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify(body),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsSubmitting(false);
      setError(result.error || (isEditing ? "Failed to update tower" : "Failed to create tower"));
      return;
    }

    if (isEditing) {
      setTowers((prev) => prev.map((t) => (t.id === data.id ? result.tower : t)));
    } else {
      setTowers((prev) => [...prev, result.tower]);
    }

    setPendingTowerLocation(null);
    setShowTowerForm(false);
    setEditingTower(null);
    setIsSubmitting(false);
  };

  const cancelTowerForm = () => {
    setPendingTowerLocation(null);
    setShowTowerForm(false);
    setSettingTower(false);
    setEditingTower(null);
    setError("");
  };


  // ---- Customer Point ----
  const startAddCustomer = () => {
    if (addingCustomer) {
      setAddingCustomer(false);
      setPendingCustomerLocation(null);
      setShowCustomerForm(false);
      setEditingCustomer(null);
      setError("");
      return;
    }
    if (customersTableMissing) {
      setError("Customer table abhi bani nahi hai. Pehle Supabase SQL Editor mein customer wala SQL chalao, phir customer add hoga.");
      return;
    }
    setAddingCustomer(true);
    setEditingCustomer(null);
    setPendingCustomerLocation(null);
    setShowCustomerForm(false);
    setAddingMarker(false);
    setSettingTower(false);
    setAddingMapPoint(false);
    setDrawingCableRoute(false);
    setMeasuring(false);
    setShowForm(false);
    setShowTowerForm(false);
    setShowCableRouteForm(false);
    setSelectedCustomer(null);
    setError("");
  };

  const cancelCustomerForm = () => {
    setShowCustomerForm(false);
    setPendingCustomerLocation(null);
    setEditingCustomer(null);
    setAddingCustomer(false);
    setError("");
  };

  // ---- Pole / Joint point ----
  const startAddMapPoint = () => {
    if (addingMapPoint) {
      setAddingMapPoint(false);
      setPendingMapPointLocation(null);
      setError("");
      return;
    }
    if (mapPointsTableMissing) {
      setError("Pole/Joint wali table abhi bani nahi hai. Pehle Supabase SQL Editor mein Pole/Joint wala SQL chalao, phir point dalega.");
      return;
    }
    setAddingMapPoint(true);
    setPendingMapPointLocation(null);
    setSelectedMapPoint(null);
    setAddingCustomer(false);
    setAddingMarker(false);
    setSettingTower(false);
    setDrawingCableRoute(false);
    setMeasuring(false);
    setShowForm(false);
    setShowTowerForm(false);
    setShowCableRouteForm(false);
    setShowCustomerForm(false);
    setSelectedCustomer(null);
    setSelectedDp(null);
    setSelectedRoute(null);
    setSelectedTower(null);
    setCustomerRouteDraft(null);
    setEditingRouteId(null);
    setEditingRouteCoords(null);
    setRouteEditMode(null);
    setHoverInfo(null);
    setMarkerMenu(null);
    setError("");
  };

  const selectMapPoint = (id: string) => {
    if (measuring && isOwner) {
      const point = mapPoints.find((item) => item.id === id);
      if (point) startMeasureFromPoint(point.kind, point);
      return;
    }
    if (drawingCableRoute || addingMarker || settingTower || addingCustomer || addingMapPoint || customerRouteDraft) return;
    const point = mapPoints.find((item) => item.id === id);
    if (!point) return;
    setHoverInfo(null);
    setPendingMapPointLocation(null);
    setSelectedMapPoint(point);
    setSelectedDp(null);
    setSelectedRoute(null);
    setSelectedTower(null);
    setSelectedCustomer(null);
    setError("");
    focusMapPoint(point.latitude, point.longitude, 17);
  };

  const handleSaveMapPoint = async (data: { kind: "pole" | "joint"; name: string; note: string; coreNo: number | null; coreColour: string | null }) => {
    setIsSubmitting(true);
    setError("");
    const isEditing = !!selectedMapPoint;
    const res = await fetch(isEditing ? `/api/map-points/${selectedMapPoint!.id}` : "/api/map-points", {
      method: isEditing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify({
        kind: data.kind,
        name: data.name || null,
        note: data.note || null,
        core_no: data.coreNo,
        core_colour: data.coreColour,
        ...(isEditing || !pendingMapPointLocation
          ? {}
          : { latitude: pendingMapPointLocation[0], longitude: pendingMapPointLocation[1] }),
      }),
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) {
      setIsSubmitting(false);
      if (result.code === "MAP_POINTS_TABLE_MISSING") setMapPointsTableMissing(true);
      setError(result.error || "Pole/Joint save nahi hua.");
      return;
    }
    if (isEditing) {
      setMapPoints((prev) => prev.map((item) => (item.id === result.point.id ? result.point : item)));
    } else {
      setMapPoints((prev) => [result.point, ...prev]);
    }
    setSelectedMapPoint(result.point);
    setPendingMapPointLocation(null);
    setIsSubmitting(false);
    setSuccessMessage(isEditing ? "Pole/Joint update ho gaya." : "Pole/Joint map par jud gaya.");
    window.setTimeout(() => setSuccessMessage(""), 4000);
  };

  const requestDeleteMapPoint = () => {
    if (!isOwner || !selectedMapPoint) return;
    setError("");
    setSuccessMessage("");
    setDeleteConfirm({
      kind: "map-point",
      id: selectedMapPoint.id,
      title: selectedMapPoint.kind === "pole" ? "Pole hatayein?" : "Joint hatayein?",
      details: [mapPointLabel(selectedMapPoint)],
      warning: "Hatane ke baad ye point map se chala jayega.",
    });
  };

  const handleDeleteMapPoint = async (id: string) => {
    if (!isOwner) return;
    setIsDeleting(id);
    try {
      const res = await fetch(`/api/map-points/${id}`, {
        method: "DELETE",
        headers: { "x-user-role": role || "" },
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(result.error || "Pole/Joint nahi hata.");
        return;
      }
      setMapPoints((prev) => prev.filter((item) => item.id !== id));
      setSelectedMapPoint(null);
      setSuccessMessage("Pole/Joint hat gaya.");
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch {
      setError("Network error: Pole/Joint nahi hata. Internet check karke dobara try karo.");
    } finally {
      setIsDeleting(null);
    }
  };

  const handleSaveCustomer = async (data: CustomerFormData) => {
    setIsSubmitting(true);
    setError("");
    const isEditing = !!editingCustomer;
    const res = await fetch(isEditing ? `/api/customers/${editingCustomer!.id}` : "/api/customers", {
      method: isEditing ? "PUT" : "POST",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify({
        name: data.name,
        user_id: data.user_id || null,
        mobile: data.mobile || null,
        franchise: data.franchise,
        dp_id: data.dp_id || null,
        output_no: data.output_no ? Number(data.output_no) : null,
        power_dbm: data.power_dbm ? Number(data.power_dbm) : null,
        plan_speed: data.plan_speed || null,
        expiry_date: data.expiry_date || null,
        note: data.note || null,
        latitude: data.latitude,
        longitude: data.longitude,
      }),
    });
    const result = await res.json().catch(() => ({}));
    if (!res.ok) {
      setIsSubmitting(false);
      if (result.code === "CUSTOMERS_TABLE_MISSING") setCustomersTableMissing(true);
      setError(result.error || "Customer save nahi hua.");
      return;
    }
    if (isEditing) {
      setCustomers((prev) => prev.map((c) => (c.id === result.customer.id ? result.customer : c)));
      setSelectedCustomer(result.customer);
    } else {
      setCustomers((prev) => [result.customer, ...prev]);
      setSelectedCustomer(result.customer);
    }
    setShowCustomerForm(false);
    setPendingCustomerLocation(null);
    setEditingCustomer(null);
    setIsSubmitting(false);
    setSuccessMessage(isEditing ? "Customer update ho gaya." : "Customer map par jud gaya.");
    window.setTimeout(() => setSuccessMessage(""), 4000);
  };

  const selectCustomer = (customer: Customer) => {
    // Measure chal raha ho to customer point measure mein jud jaye.
    if (measuring && isOwner) {
      startMeasureFromPoint("customer", customer);
      return;
    }
    if (drawingCableRoute || addingMarker || settingTower || addingCustomer || customerRouteDraft) return;
    setHoverInfo(null);
    setSelectedCustomer(customer);
    setSelectedDp(null);
    setSelectedRoute(null);
    setSelectedTower(null);
    setError("");
    focusMapPoint(customer.latitude, customer.longitude, 17);
  };

  const startEditCustomer = (customer: Customer) => {
    setEditingCustomer(customer);
    setPendingCustomerLocation([customer.latitude, customer.longitude]);
    setShowCustomerForm(true);
    setSelectedCustomer(null);
    setError("");
  };

  const requestDeleteCustomer = (id: string) => {
    if (!isOwner) return;
    const customer = customers.find((item) => item.id === id);
    setError("");
    setSuccessMessage("");
    setDeleteConfirm({
      kind: "customer",
      id,
      title: "Customer delete karein?",
      details: [
        customer?.name || "Ye customer",
        ...(customer?.user_id ? [`User ID: ${customer.user_id}`] : []),
        ...(customer ? [`Franchise: ${customer.franchise}`] : []),
      ],
      warning: "Delete ke baad ye customer point map se hat jayega.",
    });
  };

  const handleDeleteCustomer = async (id: string) => {
    if (!isOwner) return;
    setIsDeleting(id);
    try {
      const res = await fetch(`/api/customers/${id}`, {
        method: "DELETE",
        headers: { "x-user-role": role || "" },
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(result.error || "Customer delete nahi hua.");
        return;
      }
      setCustomers((prev) => prev.filter((c) => c.id !== id));
      setSelectedCustomer(null);
      setSuccessMessage("Customer delete ho gaya.");
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch {
      setError("Network error: Customer delete nahi hua. Internet check karke dobara try karo.");
    } finally {
      setIsDeleting(null);
    }
  };

  // ---- Customer cable line (DP se ghar tak draw ki hui) ----
  const startCustomerRouteDraft = (customer: Customer, mode: "draw" | "edit" | "extend") => {
    if (!isOwner) return;
    const dp = dps.find((item) => item.id === customer.dp_id);
    if (!dp) {
      setError("Pehle Edit karke customer ko DP se jodo, phir cable line banao.");
      return;
    }
    const existing = customerRouteLatLngs(customer);
    const coordinates: [number, number][] =
      mode === "draw" || existing.length < 2
        ? [
            [dp.latitude, dp.longitude],
            [customer.latitude, customer.longitude],
          ]
        : existing;
    setError("");
    setHoverInfo(null);
    setSelectedDp(null);
    setSelectedRoute(null);
    setSelectedTower(null);
    setCustomerRouteDraft({ customerId: customer.id, mode, coordinates, history: [] });
    focusMapPoint(customer.latitude, customer.longitude, Math.max(mapZoom, 17));
  };

  const cancelCustomerRouteDraft = () => {
    setCustomerRouteDraft(null);
    setError("");
  };

  const undoCustomerRouteDraft = () => {
    setCustomerRouteDraft((prev) => {
      if (!prev || prev.history.length === 0) return prev;
      return {
        ...prev,
        coordinates: prev.history[prev.history.length - 1],
        history: prev.history.slice(0, -1),
      };
    });
  };

  const moveCustomerRoutePoint = (index: number, lat: number, lng: number) => {
    setCustomerRouteDraft((prev) => {
      if (!prev || index <= 0 || index >= prev.coordinates.length - 1) return prev;
      const coordinates = prev.coordinates.map((coord, i) =>
        i === index ? ([lat, lng] as [number, number]) : coord
      );
      return { ...prev, coordinates, history: [...prev.history, prev.coordinates] };
    });
  };

  const removeCustomerRoutePoint = (index: number) => {
    setCustomerRouteDraft((prev) => {
      if (!prev || index <= 0 || index >= prev.coordinates.length - 1) return prev;
      return {
        ...prev,
        coordinates: prev.coordinates.filter((_, i) => i !== index),
        history: [...prev.history, prev.coordinates],
      };
    });
  };

  const insertCustomerRoutePoint = (index: number, lat: number, lng: number) => {
    setCustomerRouteDraft((prev) => {
      if (!prev) return prev;
      const coordinates = [...prev.coordinates];
      coordinates.splice(Math.max(1, Math.min(index, coordinates.length - 1)), 0, [lat, lng]);
      return { ...prev, coordinates, history: [...prev.history, prev.coordinates] };
    });
  };

  const saveCustomerRoute = async () => {
    if (!customerRouteDraft || !isOwner) return;
    const { customerId, coordinates } = customerRouteDraft;
    if (coordinates.length < 2) {
      setError("Cable line ke kam se kam 2 points chahiye.");
      return;
    }
    setIsSubmitting(true);
    setError("");
    try {
      const res = await fetch(`/api/customers/${customerId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-user-role": role || "" },
        body: JSON.stringify({
          route_geometry: {
            type: "LineString",
            coordinates: coordinates.map(([lat, lng]) => [lng, lat]),
          },
        }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(result.error || "Cable line save nahi hui.");
        return;
      }
      setCustomers((prev) => prev.map((c) => (c.id === result.customer.id ? result.customer : c)));
      setSelectedCustomer(result.customer);
      setCustomerRouteDraft(null);
      setSuccessMessage(`Customer cable line save ho gayi (${result.customer.route_length_meters ?? routeLengthMeters(coordinates)} m).`);
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch {
      setError("Network error: Cable line save nahi hui. Internet check karke dobara try karo.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestDeleteCustomerRoute = (customer: Customer) => {
    if (!isOwner) return;
    setError("");
    setSuccessMessage("");
    setDeleteConfirm({
      kind: "customer-route",
      id: customer.id,
      title: "Customer cable line delete karein?",
      details: [
        customer.name,
        ...(customer.route_length_meters != null ? [`Lambai: ${customer.route_length_meters} m`] : []),
      ],
      warning: "Draw ki hui line hat jayegi. DP se ghar tak seedhi dashed line dikhne lagegi, customer point rahega.",
    });
  };

  const handleDeleteCustomerRoute = async (id: string) => {
    if (!isOwner) return;
    setIsDeleting(id);
    try {
      const res = await fetch(`/api/customers/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-user-role": role || "" },
        body: JSON.stringify({ route_geometry: null }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(result.error || "Cable line delete nahi hui.");
        return;
      }
      setCustomers((prev) => prev.map((c) => (c.id === result.customer.id ? result.customer : c)));
      setSelectedCustomer(result.customer);
      setSuccessMessage("Customer cable line delete ho gayi.");
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch {
      setError("Network error: Cable line delete nahi hui. Internet check karke dobara try karo.");
    } finally {
      setIsDeleting(null);
    }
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

  const requestDeleteDp = (id: string) => {
    if (!isOwner) return;
    const dp = dps.find((item) => item.id === id);
    const connectedRoutes = cableRoutes.filter(
      (route) =>
        (route.source_type === "dp" && route.source_id === id) ||
        (route.target_type === "dp" && route.target_id === id)
    );
    setError("");
    setSuccessMessage("");
    setDeleteConfirm({
      kind: "dp",
      id,
      title: "DP delete karein?",
      details: [
        dp?.dp_number || "Ye DP",
        ...(dp ? [`Franchise: ${dp.franchise}`] : []),
        `Judi cable lines: ${connectedRoutes.length}`,
      ],
      warning: connectedRoutes.length
        ? `Is DP ke saath judi ${connectedRoutes.length} cable line bhi delete ho jayegi.`
        : "Delete ke baad ye DP map se hat jayega.",
    });
  };

  const handleDeleteDp = async (id: string) => {
    if (!isOwner) return;
    const connectedRoutes = cableRoutes.filter(
      (route) =>
        (route.source_type === "dp" && route.source_id === id) ||
        (route.target_type === "dp" && route.target_id === id)
    );

    setIsDeleting(id);
    setError("");
    setSuccessMessage("");

    try {
      const res = await fetch(`/api/dps/${id}`, {
        method: "DELETE",
        headers: { "x-user-role": role || "" },
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(result.error || "DP delete nahi hua. Dobara try karo.");
        return;
      }
      setDps((prev) => prev.filter((item) => item.id !== id));
      setCableRoutes((prev) =>
        prev.filter(
          (route) =>
            !(
              (route.source_type === "dp" && route.source_id === id) ||
              (route.target_type === "dp" && route.target_id === id)
            )
        )
      );
      setSelectedDp(null);
      setSelectedRoute(null);
      setSuccessMessage(
        connectedRoutes.length
          ? `DP aur uski ${connectedRoutes.length} cable line delete ho gayi.`
          : "DP delete ho gaya."
      );
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch {
      setError("Network error: DP delete nahi hua. Internet check karke dobara try karo.");
    } finally {
      setIsDeleting(null);
    }
  };

  const handleEditTower = async (tower: Tower) => {
    setEditingTower(tower);
    setShowTowerForm(true);
    setSettingTower(false);
    setSelectedTower(null);
    setError("");
  };

  const requestDeleteTower = (id: string) => {
    if (!isOwner) return;
    const tower = towers.find((item) => item.id === id);
    const connectedRoutes = cableRoutes.filter(
      (route) =>
        (route.source_type === "tower" && route.source_id === id) ||
        ((route.target_type as string) === "tower" && route.target_id === id)
    );
    setError("");
    setSuccessMessage("");
    setDeleteConfirm({
      kind: "tower",
      id,
      title: "Tower delete karein?",
      details: [
        tower?.name || "Ye Tower",
        ...(tower ? [`Franchise: ${tower.franchise}`] : []),
        `Judi cable lines: ${connectedRoutes.length}`,
      ],
      warning: connectedRoutes.length
        ? `Is Tower ke saath judi ${connectedRoutes.length} cable line bhi delete ho jayegi.`
        : "Delete ke baad ye Tower map se hat jayega.",
    });
  };

  const handleDeleteTower = async (id: string) => {
    if (!isOwner) return;
    const connectedRoutes = cableRoutes.filter(
      (route) =>
        (route.source_type === "tower" && route.source_id === id) ||
        ((route.target_type as string) === "tower" && route.target_id === id)
    );

    setIsDeleting(id);
    setError("");
    setSuccessMessage("");

    try {
      const res = await fetch(`/api/towers?id=${id}`, {
        method: "DELETE",
        headers: { "x-user-role": role || "" },
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(result.error || "Tower delete nahi hua. Dobara try karo.");
        return;
      }
      setTowers((prev) => prev.filter((item) => item.id !== id));
      setCableRoutes((prev) =>
        prev.filter(
          (route) =>
            !(
              (route.source_type === "tower" && route.source_id === id) ||
              ((route.target_type as string) === "tower" && route.target_id === id)
            )
        )
      );
      setSelectedTower(null);
      setSelectedRoute(null);
      setSuccessMessage(
        connectedRoutes.length
          ? `Tower aur uski ${connectedRoutes.length} cable line delete ho gayi.`
          : "Tower delete ho gaya."
      );
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch {
      setError("Network error: Tower delete nahi hua. Internet check karke dobara try karo.");
    } finally {
      setIsDeleting(null);
    }
  };

  const startAddDp = () => {
    if (addingMarker) {
      // Toggle off: cancel adding DP
      setAddingMarker(false);
      setEditingDp(null);
      setShowForm(false);
      setSettingTower(false);
      setError("");
    } else {
      // Start adding DP
      setEditingDp(null);
      setAddingMapPoint(false);
      setAddingMarker(true);
      setShowForm(false);
      setSettingTower(false);
      setDrawingCableRoute(false);
      setMeasuring(false);
      setShowTowerForm(false);
      setShowCableRouteForm(false);
      setAddingCustomer(false);
      setShowCustomerForm(false);
      setError("");
    }
  };

  const startSetTower = () => {
    if (settingTower) {
      // Toggle off: cancel setting tower
      setSettingTower(false);
      setPendingTowerLocation(null);
      setShowTowerForm(false);
      setEditingTower(null);
      setAddingMarker(false);
      setShowForm(false);
      setError("");
    } else {
      // Start setting tower
      setAddingMapPoint(false);
      setSettingTower(true);
      setAddingMarker(false);
      setShowForm(false);
      setDrawingCableRoute(false);
      setMeasuring(false);
      setShowTowerForm(false);
      setShowCableRouteForm(false);
      setError("");
    }
  };

  const startDrawCableRoute = () => {
    if (drawingCableRoute) {
      // Toggle off: cancel drawing cable route
      cancelDrawCableRoute();
    } else {
      // Start drawing cable route
      setAddingMapPoint(false);
      setDrawingCableRoute(true);
      setAddingMarker(false);
      setSettingTower(false);
      setShowForm(false);
      setShowTowerForm(false);
      setMeasuring(false);
      setCableRouteSource(null);
      setCableRoutePoints([]);
      setCableRouteTargetDpId(null);
      setShowCableRouteForm(false);
      setCableRouteFormData(null);
      setSelectedDp(null);
      setSelectedRoute(null);
      setSelectedTower(null);
      setError("");
    }
  };

  const cancelDrawCableRoute = () => {
    setDrawingCableRoute(false);
    setCableRouteSource(null);
    setCableRoutePoints([]);
    setCableRouteTargetDpId(null);
    setShowCableRouteForm(false);
    setCableRouteFormData(null);
    setError("");
  };

  // Measure tool handlers
  const startMeasure = () => {
    if (measuring) {
      // Toggle off: cancel measuring
      cancelMeasure();
    } else {
      // Start measuring
      setAddingMapPoint(false);
      setMeasuring(true);
      setAddingMarker(false);
      setSettingTower(false);
      setDrawingCableRoute(false);
      setShowForm(false);
      setShowTowerForm(false);
      setShowCableRouteForm(false);
      setCableRouteSource(null);
      setCableRoutePoints([]);
      setCableRouteTargetDpId(null);
      setCableRouteFormData(null);
      setMeasurePoints([]);
      setMeasurePointLabels([]);
      setMeasureSegments([]);
      setTotalMeasureLength(0);
      setShowMeasureSaveForm(false);
      setMeasureFormData(null);
      setSelectedDp(null);
      setSelectedRoute(null);
      setSelectedTower(null);
      setEditingRouteId(null);
      setEditingRouteCoords(null);
      setError("");
      setSuccessMessage("");
      setEditingRoute(null);
      setError("");
    }
  };

  const cancelMeasure = () => {
    setMeasuring(false);
    setMeasurePoints([]);
    setMeasurePointLabels([]);
    setMeasureSegments([]);
    setTotalMeasureLength(0);
    setShowMeasureSaveForm(false);
    setMeasureFormData(null);
    setError("");
    setSuccessMessage("");
  };

  // ESC key handler to exit all modes
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (deleteConfirm) {
          setDeleteConfirm(null);
          return;
        }
        if (markerMenu) {
          setMarkerMenu(null);
          return;
        }
        // Cancel all active modes
        if (addingMarker) {
          setAddingMarker(false);
          setEditingDp(null);
          setShowForm(false);
        }
        if (settingTower) {
          setSettingTower(false);
          setPendingTowerLocation(null);
          setShowTowerForm(false);
          setEditingTower(null);
        }
        if (drawingCableRoute) {
          cancelDrawCableRoute();
        }
        if (measuring) {
          cancelMeasure();
        }
        if (addingMapPoint) {
          setAddingMapPoint(false);
          setPendingMapPointLocation(null);
        }
        // Close side panels
        setSelectedDp(null);
        setSelectedRoute(null);
        setSelectedTower(null);
        setSelectedCustomer(null);
        setSelectedMapPoint(null);
        setShowCustomerForm(false);
        setAddingCustomer(false);
        setEditingRouteId(null);
        setEditingRouteCoords(null);
        setEditingRoute(null);
        setEditRouteFormData(null);
        setRouteEditMode(null);
        setExtendRouteEnd(null);
        setRouteEditHistory([]);
        setShowMeasureSaveForm(false);
        setError("");
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [addingMarker, settingTower, drawingCableRoute, measuring, addingMapPoint, cancelDrawCableRoute, cancelMeasure, deleteConfirm, markerMenu]);

  // Mobile par neeche wala card point ko na dhake, isliye point ko map ke upar wale hisse mein rakho.
  const focusMapPoint = (latitude: number, longitude: number, zoom = 17) => {
    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const latitudeOffset = isMobile ? 0.0022 * Math.pow(2, 17 - zoom) : 0;
    setMapCenter([latitude - latitudeOffset, longitude]);
    setMapZoom(zoom);
  };

  const mapSearchResults = useMemo<MapSearchResult[]>(() => {
    const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
    const query = normalize(mapSearch.trim());
    const allResults: MapSearchResult[] = [
      ...dps.map((dp) => {
        const digits = dp.dp_number.replace(/\D/g, "");
        return {
          key: `dp-${dp.id}`,
          kind: "dp" as const,
          title: digits ? `DP ${digits} · ${dp.dp_number}` : dp.dp_number,
          subtitle: `${dp.franchise} · ${dp.cable?.name || "Cable nahi"} · Core ${dp.input_core_no} · ${dp.power_dbm} dBm`,
          dp,
        };
      }),
      ...towers.map((tower, index) => ({
        key: `tower-${tower.id}`,
        kind: "tower" as const,
        title: `Tower ${index + 1} · ${tower.name}`,
        subtitle: `${tower.franchise}${tower.description ? ` · ${tower.description}` : ""}`,
        tower,
      })),
      ...customers.map((customer) => {
        const dp = dps.find((item) => item.id === customer.dp_id);
        return {
          key: `customer-${customer.id}`,
          kind: "customer" as const,
          title: customer.user_id ? `${customer.name} · ${customer.user_id}` : customer.name,
          subtitle: `Customer · ${customer.franchise}${customer.mobile ? ` · ${customer.mobile}` : ""}${dp ? ` · ${dp.dp_number}` : ""}${customer.expiry_date ? ` · Expiry ${customer.expiry_date}` : ""}`,
          customer,
        };
      }),
      ...cables.map((cable) => {
        const routeCount = cableRoutes.filter((route) => route.cable_id === cable.id).length;
        const dpCount = dps.filter((dp) => dp.cable_id === cable.id).length;
        return {
          key: `cable-${cable.id}`,
          kind: "cable" as const,
          title: cable.name,
          subtitle: `${cable.franchise} · ${cable.core_count} core · ${routeCount} line · ${dpCount} DP`,
          cable,
        };
      }),
    ];

    if (!query) return allResults.slice(0, 8);

    return allResults
      .map((result) => {
        const haystack = normalize(`${result.title} ${result.subtitle} ${result.kind}`);
        const score = haystack === query ? 0 : haystack.startsWith(query) ? 1 : haystack.includes(query) ? 2 : 99;
        return { result, score };
      })
      .filter((item) => item.score < 99)
      .sort((a, b) => a.score - b.score || a.result.title.localeCompare(b.result.title))
      .slice(0, 8)
      .map((item) => item.result);
  }, [mapSearch, dps, towers, cables, cableRoutes, customers]);

  const selectSearchResult = (result: MapSearchResult) => {
    setMapSearch("");
    setSearchFocused(false);
    setError("");

    if (result.customer) {
      selectCustomer(result.customer);
      return;
    }

    if (result.dp) {
      setSelectedDp(result.dp);
      setSelectedRoute(null);
      setSelectedTower(null);
      setSelectedCustomer(null);
      focusMapPoint(result.dp.latitude, result.dp.longitude, 17);
      return;
    }

    if (result.tower) {
      setSelectedTower(result.tower);
      setSelectedDp(null);
      setSelectedRoute(null);
      setSelectedCustomer(null);
      focusMapPoint(result.tower.latitude, result.tower.longitude, 17);
      return;
    }

    if (result.cable) {
      const route = cableRoutes.find((item) => item.cable_id === result.cable?.id);
      if (route && route.route_geometry.coordinates.length > 0) {
        const middle = route.route_geometry.coordinates[Math.floor(route.route_geometry.coordinates.length / 2)];
        setSelectedRoute(route);
        setSelectedDp(null);
        setSelectedTower(null);
        setSelectedCustomer(null);
        focusMapPoint(middle[1], middle[0], 16);
        return;
      }

      const dp = dps.find((item) => item.cable_id === result.cable?.id);
      if (dp) {
        setSelectedDp(dp);
        setSelectedRoute(null);
        setSelectedTower(null);
        focusMapPoint(dp.latitude, dp.longitude, 17);
        return;
      }

      setError("Is cable ki koi DP ya line map par nahi hai.");
    }
  };

  // Context menu handlers for measure mode
  const startMeasureFromPoint = (type: "dp" | "tower" | "customer" | "pole" | "joint", data: DP | Tower | Customer | MapPoint) => {
    const lat = data.latitude;
    const lng = data.longitude;
    const point: [number, number] = [lng, lat];
    const label = {
      name: type === "dp" ? (data as DP).dp_number
        : type === "customer" ? (data as Customer).name
        : type === "pole" || type === "joint" ? mapPointLabel(data as MapPoint)
        : (data as Tower).name,
      type: type as "tower" | "dp" | "customer" | "pole" | "joint",
    };

    setMeasurePoints(prev => {
      // Prevent duplicate points (same coordinates as last point)
      const lastPoint = prev[prev.length - 1];
      if (lastPoint && Math.abs(lastPoint[0] - point[0]) < 0.00001 && Math.abs(lastPoint[1] - point[1]) < 0.00001) {
        return prev; // Skip adding duplicate
      }
      const newPoints = [...prev, point];
      if (newPoints.length >= 2) {
        const segments = calculateSegmentLengths(newPoints);
        setMeasureSegments(segments);
        setTotalMeasureLength(calculateTotalLength(segments));
      }
      return newPoints;
    });

    setMeasurePointLabels(prev => {
      const lastLabel = prev[prev.length - 1];
      if (lastLabel && lastLabel.name === label.name && lastLabel.type === label.type) {
        return prev; // Skip adding duplicate label
      }
      return [...prev, label];
    });
    setMeasuring(true);
    setSelectedDp(null);
    setSelectedTower(null);
    setSelectedRoute(null);
    setSelectedCustomer(null);
  };

  const undoMeasure = () => {
    if (measurePoints.length === 0) return;
    setMeasurePoints(prev => prev.slice(0, -1));
    setMeasurePointLabels(prev => prev.slice(0, -1));
    if (measurePoints.length >= 2) {
      const newPoints = measurePoints.slice(0, -1);
      const segments = calculateSegmentLengths(newPoints);
      setMeasureSegments(segments);
      setTotalMeasureLength(calculateTotalLength(segments));
    } else {
      setMeasureSegments([]);
      setTotalMeasureLength(0);
    }
  };

  const clearAllMeasure = () => {
    setMeasurePoints([]);
    setMeasurePointLabels([]);
    setMeasureSegments([]);
    setTotalMeasureLength(0);
    setShowMeasureSaveForm(false);
    setMeasureFormData(null);
  };

  // Find nearest tower or DP to a coordinate (within ~50m threshold)
  const findNearestFeature = (lat: number, lng: number): { name: string; type: "tower" | "dp" | "customer"; id: string } | null => {
    const thresholdMeters = 50; // 50 meter threshold to snap to tower/DP/customer
    let nearest: { name: string; type: "tower" | "dp" | "customer"; id: string; distance: number } | null = null;

    // Check towers
    for (const tower of towers) {
      const dist = haversineDistance(lat, lng, tower.latitude, tower.longitude);
      if (dist <= thresholdMeters && (!nearest || dist < nearest.distance)) {
        nearest = { name: tower.name, type: "tower", id: tower.id, distance: dist };
      }
    }

    // Check DPs
    for (const dp of dps) {
      const dist = haversineDistance(lat, lng, dp.latitude, dp.longitude);
      if (dist <= thresholdMeters && (!nearest || dist < nearest.distance)) {
        nearest = { name: dp.dp_number, type: "dp", id: dp.id, distance: dist };
      }
    }

    // Check customers (ghar wala point)
    for (const customer of customers) {
      const dist = haversineDistance(lat, lng, customer.latitude, customer.longitude);
      if (dist <= thresholdMeters && (!nearest || dist < nearest.distance)) {
        nearest = { name: customer.name, type: "customer", id: customer.id, distance: dist };
      }
    }

    return nearest ? { name: nearest.name, type: nearest.type, id: nearest.id } : null;
  };

  const handleMeasureMapClick = (lat: number, lng: number) => {
    if (!measuring || !isOwner) return;

    const newPoint: [number, number] = [lng, lat];

    // Detect if clicked near a tower or DP
    const nearest = findNearestFeature(lat, lng);
    const label = nearest
      ? { name: nearest.name, type: nearest.type as "tower" | "dp" | "customer" }
      : { name: "Road Point", type: "road" as const };

    setMeasurePoints(prev => {
      // Prevent duplicate points (same coordinates as last point)
      const lastPoint = prev[prev.length - 1];
      if (lastPoint && Math.abs(lastPoint[0] - newPoint[0]) < 0.00001 && Math.abs(lastPoint[1] - newPoint[1]) < 0.00001) {
        return prev; // Skip adding duplicate
      }
      const newPoints = [...prev, newPoint];
      // Calculate segments
      if (newPoints.length >= 2) {
        const segments = calculateSegmentLengths(newPoints);
        setMeasureSegments(segments);
        setTotalMeasureLength(calculateTotalLength(segments));
      }
      return newPoints;
    });

    setMeasurePointLabels(prev => {
      const lastLabel = prev[prev.length - 1];
      if (lastLabel && lastLabel.name === label.name && lastLabel.type === label.type) {
        return prev; // Skip adding duplicate label
      }
      return [...prev, label];
    });
  };

  const finishMeasure = () => {
    if (measurePoints.length < 2) {
      setError("Need at least 2 points to measure");
      return;
    }
    // Show save form
    setShowMeasureSaveForm(true);
    // Find nearest tower/DP for source and target
    // For now, we'll let user select in the form
    setError("");
  };

  const handleSaveMeasureRoute = async (data: { sourceType: "tower" | "dp"; sourceId: string; targetType: "tower" | "dp"; targetId: string; cableId: string; coreNumber: number }) => {
    if (measurePoints.length < 2) return;

    setIsSubmitting(true);
    setError("");

    const cable = cables.find(c => c.id === data.cableId);
    if (!cable) {
      setIsSubmitting(false);
      setError("Cable not found");
      return;
    }

    // Verify source and target match franchise
    if (data.sourceType === "tower") {
      const tower = towers.find(t => t.id === data.sourceId);
      if (!tower) {
        setIsSubmitting(false);
        setError(`Source tower must be ${cable.franchise} franchise (cable is ${cable.franchise})`);
        return;
      }
    } else {
      const dp = dps.find(d => d.id === data.sourceId);
      if (!dp || dp.franchise !== cable.franchise) {
        setIsSubmitting(false);
        setError(`Source DP must be ${cable.franchise} franchise (cable is ${cable.franchise})`);
        return;
      }
    }

    if (data.targetType === "tower") {
      const tower = towers.find(t => t.id === data.targetId);
      if (!tower) {
        setIsSubmitting(false);
        setError(`Target tower must be ${cable.franchise} franchise (cable is ${cable.franchise})`);
        return;
      }
    } else {
      const dp = dps.find(d => d.id === data.targetId);
      if (!dp || dp.franchise !== cable.franchise) {
        setIsSubmitting(false);
        setError(`Target DP must be ${cable.franchise} franchise (cable is ${cable.franchise})`);
        return;
      }
    }

    const res = await fetch("/api/cable-routes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify({
        franchise: cable.franchise,
        cable_id: data.cableId,
        source_type: data.sourceType,
        source_id: data.sourceId,
        target_type: data.targetType,
        target_id: data.targetId,
        coordinates: measurePoints,
        core_number: data.coreNumber,
      }),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsSubmitting(false);
      setError(result.error || "Failed to create cable route from measurement");
      return;
    }

    setCableRoutes(prev => [...prev, {
      ...result.route,
      cableName: cable.name,
    }]);

    cancelMeasure();
    setSuccessMessage(`Cable route saved successfully! (${cable.name})`);
    setTimeout(() => setSuccessMessage(""), 3000);
    setIsSubmitting(false);
  };

  const cancelMeasureForm = () => {
    setShowMeasureSaveForm(false);
    setMeasureFormData(null);
    setError("");
    setSuccessMessage("");
  };

  const handleSaveCableRoute = async (data: { cableId: string; coreNumber: number }) => {
    if (!cableRouteSource || !cableRouteTargetDpId || cableRoutePoints.length < 2) return;

    setIsSubmitting(true);
    setError("");

    const cable = cables.find(c => c.id === data.cableId);
    if (!cable) {
      setIsSubmitting(false);
      setError("Cable not found");
      return;
    }

    const res = await fetch("/api/cable-routes", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-role": role || "" },
      body: JSON.stringify({
        franchise: cableRouteSource.franchise,
        cable_id: data.cableId,
        source_type: cableRouteSource.type,
        source_id: cableRouteSource.id,
        target_type: "dp",
        target_id: cableRouteTargetDpId,
        coordinates: cableRoutePoints,
        core_number: data.coreNumber,
      }),
    });

    const result = await res.json();
    if (!res.ok) {
      setIsSubmitting(false);
      setError(result.error || "Failed to create cable route");
      return;
    }

    setCableRoutes(prev => [...prev, {
      ...result.route,
      cableName: cable.name,
    }]);

    cancelDrawCableRoute();
    setIsSubmitting(false);
  };

  const cancelCableRouteForm = () => {
    cancelDrawCableRoute();
  };

  const handleCableRouteMapClick = (lat: number, lng: number) => {
    if (!drawingCableRoute || !isOwner) return;

    if (!cableRouteSource) {
      // First click - find nearest tower within ~100m
      const MAX_DISTANCE = 0.001; // ~100m in degrees
      let nearestTower = null;
      let minDist = MAX_DISTANCE;

      for (const tower of towers) {
        const dLat = tower.latitude - lat;
        const dLng = tower.longitude - lng;
        const dist = Math.sqrt(dLat * dLat + dLng * dLng);
        if (dist < minDist) {
          minDist = dist;
          nearestTower = tower;
        }
      }

      if (nearestTower) {
        setCableRouteSource({
          type: "tower",
          id: nearestTower.id,
          position: [nearestTower.latitude, nearestTower.longitude],
          franchise: nearestTower.franchise
        });
        setCableRoutePoints([[nearestTower.longitude, nearestTower.latitude]]);
        setError("");
      } else {
        setError("Click near a Tower / Main Point to start");
      }
    } else if (!showCableRouteForm) {
      // Intermediate clicks - add points to route
      setCableRoutePoints(prev => [...prev, [lng, lat]]);
    }
  };

  // Route editing / extending handlers
  const getRouteCoreNumber = (route: CableRoute) => {
    const targetDp = dps.find((dp) => dp.id === route.target_id);
    return route.core_number || route.route_geometry.core_number || targetDp?.input_core_no || 1;
  };

  const getRouteEndpointLabel = (route: CableRoute, end: "source" | "target") => {
    if (end === "target") {
      const targetDp = dps.find((dp) => dp.id === route.target_id);
      return targetDp ? `DP ${targetDp.dp_number}` : "DP";
    }
    if (route.source_type === "tower") {
      const sourceTower = towers.find((tower) => tower.id === route.source_id);
      return sourceTower ? `Tower ${sourceTower.name}` : "Tower";
    }
    const sourceDp = dps.find((dp) => dp.id === route.source_id);
    return sourceDp ? `DP ${sourceDp.dp_number}` : "DP";
  };

  const beginRouteEdit = (
    route: CableRoute,
    mode: "edit" | "extend",
    end: "source" | "target" | null = null
  ) => {
    if (!isOwner) return;
    setEditingRouteId(route.id);
    setEditingRouteCoords(route.route_geometry.coordinates.map((coord) => [...coord] as [number, number]));
    setEditingRoute(route);
    setEditRouteFormData({ cableId: route.cable_id, coreNumber: getRouteCoreNumber(route) });
    setRouteEditMode(mode);
    setExtendRouteEnd(end);
    setRouteEditHistory([]);
    setSelectedRoute(null);
    setSelectedDp(null);
    setSelectedTower(null);
    setError("");
    setSuccessMessage("");
  };

  const startEditRoute = (route: CableRoute) => beginRouteEdit(route, "edit");

  const startExtendRoute = (route: CableRoute, end: "source" | "target") =>
    beginRouteEdit(route, "extend", end);

  const cancelEditRoute = () => {
    setEditingRouteId(null);
    setEditingRouteCoords(null);
    setEditingRoute(null);
    setEditRouteFormData(null);
    setRouteEditMode(null);
    setExtendRouteEnd(null);
    setRouteEditHistory([]);
    setError("");
  };

  const updateEditingRouteCoords = (coordinates: [number, number][]) => {
    if (!editingRouteCoords) return;
    setRouteEditHistory((prev) => [...prev.slice(-49), editingRouteCoords]);
    setEditingRouteCoords(coordinates);
    setError("");
  };

  const undoRouteEdit = () => {
    if (routeEditHistory.length === 0) return;
    const previous = routeEditHistory[routeEditHistory.length - 1];
    setEditingRouteCoords(previous);
    setRouteEditHistory(routeEditHistory.slice(0, -1));
    setError("");
  };

  const handleRoutePointsChange = async (_routeId: string, coordinates: [number, number][]) => {
    updateEditingRouteCoords(coordinates);
  };

  const handleAddRoutePoint = async (_routeId: string, index: number, latLng: [number, number]) => {
    if (!editingRouteCoords) return;
    const updatedCoords = [...editingRouteCoords];
    updatedCoords.splice(index, 0, latLng);
    updateEditingRouteCoords(updatedCoords);
  };

  const handleRemoveRoutePoint = async (_routeId: string, index: number) => {
    if (!editingRouteCoords || editingRouteCoords.length <= 2) return;
    if (index <= 0 || index >= editingRouteCoords.length - 1) {
      setError("Line ke pehle aur aakhri point delete nahi honge. Beech wala point hatao, ya Undo dabao.");
      return;
    }
    updateEditingRouteCoords(editingRouteCoords.filter((_, i) => i !== index));
  };

  const handleExtendRouteMapClick = (lat: number, lng: number) => {
    if (!isOwner || !editingRouteId || routeEditMode !== "extend" || !extendRouteEnd || !editingRouteCoords) return;
    const newPoint: [number, number] = [lng, lat];
    const nearestExistingPoint =
      extendRouteEnd === "source"
        ? editingRouteCoords[0]
        : editingRouteCoords[editingRouteCoords.length - 1];
    if (
      nearestExistingPoint &&
      Math.abs(nearestExistingPoint[0] - newPoint[0]) < 0.000001 &&
      Math.abs(nearestExistingPoint[1] - newPoint[1]) < 0.000001
    ) {
      return;
    }
    updateEditingRouteCoords(
      extendRouteEnd === "source"
        ? [newPoint, ...editingRouteCoords]
        : [...editingRouteCoords, newPoint]
    );
  };

  const saveEditRoute = async (data?: { cableId: string; coreNumber: number }) => {
    if (!isOwner || !editingRouteId || !editingRoute || !editingRouteCoords || editingRouteCoords.length < 2) return;
    const formData = data || editRouteFormData;
    if (!formData?.cableId) {
      setError("Pehle cable chuno, phir Save dabao.");
      return;
    }
    const cable = cables.find((item) => item.id === formData.cableId);
    if (!cable) {
      setError("Chuni hui cable nahi mili. Cable dobara chuno.");
      return;
    }
    if (!Number.isInteger(formData.coreNumber) || formData.coreNumber < 1 || formData.coreNumber > cable.core_count) {
      setError(`Core number 1 se ${cable.core_count} ke beech hona chahiye.`);
      return;
    }

    setIsSubmitting(true);
    setError("");
    setSuccessMessage("");
    const wasExtending = routeEditMode === "extend";

    try {
      const res = await fetch(`/api/cable-routes/${editingRouteId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-user-role": role || "" },
        body: JSON.stringify({
          coordinates: editingRouteCoords,
          cable_id: formData.cableId,
          core_number: formData.coreNumber,
        }),
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok || !result.route) {
        setError(result.error || "Line save nahi hui. Dobara Save dabao.");
        return;
      }

      const updatedRoute: CableRoute = {
        ...editingRoute,
        ...result.route,
        cableName: cable.name,
        core_number: result.route.core_number ?? formData.coreNumber,
      };
      const deletedDuplicateIds: string[] = Array.isArray(result.deleted_duplicate_ids)
        ? result.deleted_duplicate_ids
        : [];
      setCableRoutes((prev) =>
        prev
          .filter((route) => !deletedDuplicateIds.includes(route.id))
          .map((route) => (route.id === editingRouteId ? updatedRoute : route))
      );
      cancelEditRoute();
      setSelectedRoute(updatedRoute);
      setSuccessMessage(
        (wasExtending
          ? `Line extend ho gayi. Nayi lambai ${updatedRoute.length_meters} m hai.`
          : `Line save ho gayi. Lambai ${updatedRoute.length_meters} m hai.`) +
          (deletedDuplicateIds.length > 0
            ? ` Isi jagah padi ${deletedDuplicateIds.length} duplicate line bhi saaf ho gayi.`
            : "")
      );
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch {
      setError("Network error: line save nahi hui. Internet check karke dobara Save dabao.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestDeleteRoute = (routeId: string) => {
    if (!isOwner) return;
    const route = cableRoutes.find((item) => item.id === routeId) || selectedRoute;
    if (!route) {
      setError("Line nahi mili. Map par line dobara chuno.");
      return;
    }
    const fromLabel = getRouteEndpointLabel(route, "source");
    const toLabel = getRouteEndpointLabel(route, "target");
    const duplicateCount = cableRoutes.filter(
      (item) =>
        item.source_type === route.source_type &&
        item.source_id === route.source_id &&
        item.target_type === route.target_type &&
        item.target_id === route.target_id &&
        JSON.stringify(item.route_geometry.coordinates) ===
          JSON.stringify(route.route_geometry.coordinates)
    ).length;
    setError("");
    setSuccessMessage("");
    setDeleteConfirm({
      kind: "route",
      id: routeId,
      title: "Line delete karein?",
      details: [
        `${fromLabel} se ${toLabel} tak`,
        `Lambai: ${route.length_meters} m`,
        ...(duplicateCount > 1
          ? [`Isi jagah ${duplicateCount} ek jaise line padi hain — delete se sab hatengi, line phir nahi dikhegi.`]
          : []),
      ],
      warning: "Delete ke baad line aur uska meter label map se hat jayega.",
    });
  };

  const handleDeleteRoute = async (routeId: string) => {
    if (!isOwner) return;

    setIsDeleting(routeId);
    setError("");
    setSuccessMessage("");

    try {
      const res = await fetch(`/api/cable-routes?id=${routeId}`, {
        method: "DELETE",
        headers: { "x-user-role": role || "" },
      });
      const result = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(result.error || "Line delete nahi hui. Dobara try karo.");
        return;
      }
      const deletedIds: string[] = Array.isArray(result.deleted_route_ids)
        ? result.deleted_route_ids
        : [routeId];
      setCableRoutes((prev) => prev.filter((item) => !deletedIds.includes(item.id)));
      setSelectedRoute(null);
      if (editingRouteId === routeId) cancelEditRoute();
      setSuccessMessage(
        deletedIds.length > 1
          ? `Line delete ho gayi. Isi jagah padi ${deletedIds.length} ek jaise line sab hat gayi.`
          : "Line delete ho gayi."
      );
      window.setTimeout(() => setSuccessMessage(""), 4000);
    } catch {
      setError("Network error: line delete nahi hui. Internet check karke dobara try karo.");
    } finally {
      setIsDeleting(null);
    }
  };

  const confirmDelete = () => {
    if (!deleteConfirm || isDeleting) return;
    const { kind, id } = deleteConfirm;
    // Dialog pehle band karo taaki success/error message saaf dikhe.
    setDeleteConfirm(null);
    if (kind === "route") {
      void handleDeleteRoute(id);
    } else if (kind === "dp") {
      void handleDeleteDp(id);
    } else if (kind === "customer") {
      void handleDeleteCustomer(id);
    } else if (kind === "customer-route") {
      void handleDeleteCustomerRoute(id);
    } else if (kind === "map-point") {
      void handleDeleteMapPoint(id);
    } else {
      void handleDeleteTower(id);
    }
  };

  const selectDp = (dp: DP) => {
    // Measuring ke samay DP click karne se wahi measure point ban jaye.
    if (measuring && isOwner) {
      startMeasureFromPoint("dp", dp);
      return;
    }

    // If in cable route drawing mode and we have a source, this is the target DP
    if (drawingCableRoute && cableRouteSource && !showCableRouteForm) {
      // Check if same franchise
      if (dp.franchise !== cableRouteSource.franchise) {
        setError(`Target DP must be same franchise (${cableRouteSource.franchise})`);
        return;
      }

      // Add DP as final point
      const finalPoints: [number, number][] = [...cableRoutePoints, [dp.longitude, dp.latitude]];
      setCableRoutePoints(finalPoints);
      setCableRouteTargetDpId(dp.id);

      // Show form to select cable and core
      const availableCables = cables.filter(c => c.franchise === cableRouteSource.franchise);
      if (availableCables.length === 0) {
        setError(`No cables available for ${cableRouteSource.franchise}`);
        return;
      }

      setShowCableRouteForm(true);
      setCableRouteFormData({ cableId: availableCables[0].id, coreNumber: 1 });
      setSelectedDp(null);
      setError("");
      return;
    }

    // Desktop + mobile dono par jaankari fixed side panel / neeche wale card mein.
    // Point ke upar koi box/menu nahi khulta. Measure from here panel mein bada button hai.
    setHoverInfo(null);
    setSelectedDp(dp);
    setSelectedRoute(null);
    setSelectedTower(null);
    setSelectedCustomer(null);
    focusMapPoint(dp.latitude, dp.longitude, 17);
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
    cancelDrawCableRoute();
    setError("");
  };

  const selectRoute = (routeLike: { id: string }) => {
    if (editingRouteId) return;
    const route = cableRoutes.find((item) => item.id === routeLike.id);
    if (!route) {
      setError("Ye line ab map par nahi hai. Page refresh karke dobara try karo.");
      return;
    }
    setHoverInfo(null);
    setSelectedRoute(route);
    setSelectedDp(null);
    setSelectedTower(null);
    setSelectedCustomer(null);
    setError("");
    if (typeof window !== "undefined" && window.innerWidth < 640 && route.route_geometry.coordinates.length > 0) {
      const middle = route.route_geometry.coordinates[Math.floor(route.route_geometry.coordinates.length / 2)];
      focusMapPoint(middle[1], middle[0], Math.max(mapZoom, 16));
    }
  };

  const selectTower = (tower: Tower) => {
    // Measuring ke samay Tower click karne se wahi measure point ban jaye.
    if (measuring && isOwner) {
      startMeasureFromPoint("tower", tower);
      return;
    }

    // Cable route drawing mein pehla Tower click source ban jaye.
    if (drawingCableRoute && isOwner && !cableRouteSource) {
      setCableRouteSource({
        type: "tower",
        id: tower.id,
        position: [tower.latitude, tower.longitude],
        franchise: tower.franchise,
      });
      setCableRoutePoints([[tower.longitude, tower.latitude]]);
      setError("");
      return;
    }

    // Desktop + mobile dono par jaankari fixed side panel / neeche wale card mein.
    setHoverInfo(null);
    setSelectedTower(tower);
    setSelectedDp(null);
    setSelectedRoute(null);
    setSelectedCustomer(null);
    focusMapPoint(tower.latitude, tower.longitude, 17);
  };

  const closeDetail = () => {
    setSelectedDp(null);
    setSelectedRoute(null);
    setSelectedTower(null);
    setSelectedCustomer(null);
    setSelectedMapPoint(null);
    setPendingMapPointLocation(null);
  };

  // Right-click menu se Measure / View Info
  const measureFromMenu = () => {
    if (!markerMenu || !isOwner) return;
    const { kind, id } = markerMenu;
    setMarkerMenu(null);
    setHoverInfo(null);
    // Dusre mode band karke measuring saaf shuru karo.
    setAddingMarker(false);
    setSettingTower(false);
    setDrawingCableRoute(false);
    setShowForm(false);
    setShowTowerForm(false);
    setShowCableRouteForm(false);
    setShowMeasureSaveForm(false);
    cancelEditRoute();
    if (!measuring) {
      setMeasurePoints([]);
      setMeasurePointLabels([]);
      setMeasureSegments([]);
      setTotalMeasureLength(0);
    }
    if (kind === "dp") {
      const dp = dps.find((item) => item.id === id);
      if (dp) startMeasureFromPoint("dp", dp);
    } else if (kind === "customer") {
      const customer = customers.find((item) => item.id === id);
      if (customer) startMeasureFromPoint("customer", customer);
    } else if (kind === "map-point") {
      const point = mapPoints.find((item) => item.id === id);
      if (point) startMeasureFromPoint(point.kind, point);
    } else {
      const tower = towers.find((item) => item.id === id);
      if (tower) startMeasureFromPoint("tower", tower);
    }
  };

  const viewInfoFromMenu = () => {
    if (!markerMenu) return;
    const { kind, id } = markerMenu;
    setMarkerMenu(null);
    setHoverInfo(null);
    if (kind === "dp") {
      const dp = dps.find((item) => item.id === id);
      if (dp) {
        setSelectedDp(dp);
        setSelectedRoute(null);
        setSelectedTower(null);
        setSelectedCustomer(null);
        focusMapPoint(dp.latitude, dp.longitude, 17);
      }
    } else if (kind === "customer") {
      const customer = customers.find((item) => item.id === id);
      if (customer) {
        setSelectedCustomer(customer);
        setSelectedDp(null);
        setSelectedRoute(null);
        setSelectedTower(null);
        focusMapPoint(customer.latitude, customer.longitude, 17);
      }
    } else if (kind === "map-point") {
      const point = mapPoints.find((item) => item.id === id);
      if (point) {
        setSelectedMapPoint(point);
        setPendingMapPointLocation(null);
        setSelectedDp(null);
        setSelectedRoute(null);
        setSelectedTower(null);
        setSelectedCustomer(null);
        focusMapPoint(point.latitude, point.longitude, 17);
      }
    } else {
      const tower = towers.find((item) => item.id === id);
      if (tower) {
        setSelectedTower(tower);
        setSelectedDp(null);
        setSelectedRoute(null);
        focusMapPoint(tower.latitude, tower.longitude, 17);
      }
    }
  };

  const handleMapMove = (center: [number, number], zoom: number) => {
    setMapCenter(center);
    setMapZoom(zoom);
  };

  if (authLoading) {
    return (
      <div className="flex h-[calc(100dvh-4rem)] items-center justify-center bg-slate-950">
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
    cableMeters:
      cableRoutes.find((r) => r.target_id === dp.id)?.length_meters ?? null,
    outputs: dp.outputs ?? [],
    onClick: () => selectDp(dp),
  }));

  const towerMarkers = towers.map((tower, index) => ({
    id: tower.id,
    position: [tower.latitude, tower.longitude] as [number, number],
    franchise: tower.franchise,
    name: tower.name,
    latitude: tower.latitude,
    longitude: tower.longitude,
    description: tower.description,
    created_at: tower.created_at,
    towerNumber: index + 1, // Tower number based on creation order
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

  const customerMarkers = customers.map((customer) => {
    const dp = dps.find((item) => item.id === customer.dp_id);
    return {
      id: customer.id,
      name: customer.name,
      franchise: customer.franchise,
      position: [customer.latitude, customer.longitude] as [number, number],
      expiryDate: customer.expiry_date,
      dpPosition: dp ? ([dp.latitude, dp.longitude] as [number, number]) : null,
      routeCoordinates: customerRouteLatLngs(customer),
      routeLengthMeters: customer.route_length_meters ?? null,
    };
  });

  // Hover jaankari: map point ke upar box nahi, fixed right side card.
  // Koi panel/mode khula ho to hover card nahi dikhta — ek samay par ek hi box.
  const panelOpen = showForm || showTowerForm || selectedDp || selectedRoute || selectedTower ||
    showMeasureSaveForm || showCableRouteForm || editingRouteId || showCustomerForm || selectedCustomer ||
    selectedMapPoint || pendingMapPointLocation;
  const hoverDp = hoverInfo?.kind === "dp" ? dps.find((dp) => dp.id === hoverInfo.id) : undefined;
  const hoverTower = hoverInfo?.kind === "tower" ? towers.find((t) => t.id === hoverInfo.id) : undefined;
  const hoverRoute = hoverInfo?.kind === "route" ? cableRoutes.find((r) => r.id === hoverInfo.id) : undefined;
  const hoverCustomer = hoverInfo?.kind === "customer" ? customers.find((c) => c.id === hoverInfo.id) : undefined;
  const hoverMapPoint = hoverInfo?.kind === "map-point" ? mapPoints.find((p) => p.id === hoverInfo.id) : undefined;
  const showHoverCard = !!hoverInfo && !panelOpen && !measuring && !drawingCableRoute && !customerRouteDraft &&
    !addingMarker && !settingTower && !addingCustomer && !addingMapPoint && !!(hoverDp || hoverTower || hoverRoute || hoverCustomer || hoverMapPoint);

  return (
    <div className="flex h-[calc(100dvh-4rem)] bg-slate-950">
      {/* Toolbar - Owner ke button + Customer button (Owner + Engineer dono) */}
      {(isOwner || role === "engineer") && (
        <div className="fixed right-4 top-[132px] z-[850] flex flex-col items-end gap-2 sm:right-6 sm:top-20">
          {isOwner && (<>
          <button
            onClick={startAddDp}
            disabled={settingTower || drawingCableRoute || measuring || !!editingRouteId || addingCustomer}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-blue-600 border-4 border-white flex items-center justify-center text-white shadow-2xl shadow-blue-600/50 transition-all hover:bg-blue-500 hover:shadow-2xl hover:shadow-blue-600/60 hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-blue-400 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950 animate-pulse"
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
            disabled={addingMarker || drawingCableRoute || measuring || !!editingRouteId || addingCustomer}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-amber-600 border-4 border-white flex items-center justify-center text-white shadow-2xl shadow-amber-600/50 transition-all hover:bg-amber-500 hover:shadow-2xl hover:shadow-amber-600/60 hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-amber-400 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950 animate-pulse"
            title={settingTower ? "Cancel setting Tower" : "Set Tower / Main Point"}
            aria-label={settingTower ? "Cancel setting Tower" : "Set Tower / Main Point"}
            aria-pressed={settingTower}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
              <circle cx="12" cy="6.5" r="1.4" fill="currentColor" stroke="none" />
              <path d="M8.8 3.8a4.6 4.6 0 0 0 0 5.4M15.2 3.8a4.6 4.6 0 0 1 0 5.4" />
              <path d="M12 8.5 6.8 21M12 8.5l5.2 12.5" />
              <path d="M9.6 14.5h4.8M8.4 17.8h7.2" />
            </svg>
          </button>

          {/* Draw Cable Route Button - Visible for Owner in toolbar */}
          <button
            onClick={startDrawCableRoute}
            disabled={addingMarker || settingTower || measuring || !!editingRouteId || addingCustomer}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-emerald-600 border-4 border-white flex items-center justify-center text-white shadow-2xl shadow-emerald-600/50 transition-all hover:bg-emerald-500 hover:shadow-2xl hover:shadow-emerald-600/60 hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-emerald-400 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950 animate-pulse"
            title={drawingCableRoute ? "Cancel drawing cable route" : "Draw Cable Route"}
            aria-label={drawingCableRoute ? "Cancel drawing cable route" : "Draw Cable Route"}
            aria-pressed={drawingCableRoute}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="flex-shrink-0">
              <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>
              <path d="M6.5 2H20v20"/>
              <path d="M3 4h13M3 8h13M3 12h13M3 16h13"/>
            </svg>
          </button>

          {/* Measure Button - Visible for Owner in toolbar */}
          <button
            onClick={startMeasure}
            disabled={addingMarker || settingTower || drawingCableRoute || !!editingRouteId || addingCustomer}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-violet-600 border-4 border-white flex items-center justify-center text-white shadow-2xl shadow-violet-600/50 transition-all hover:bg-violet-500 hover:shadow-2xl hover:shadow-violet-600/60 hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-violet-400 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950 animate-pulse"
            title={measuring ? "Cancel measuring" : "Measure Distance"}
            aria-label={measuring ? "Cancel measuring" : "Measure Distance"}
            aria-pressed={measuring}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="flex-shrink-0">
              <path d="M3 3h18v18H3z" />
              <path d="M12 3v18" />
              <path d="M3 12h18" />
              <path d="M16 3l-4 4-4-4" />
              <path d="M8 21l4-4 4 4" />
              <path d="M3 8l4-4 4 4" />
              <path d="M21 16l-4 4-4-4" />
            </svg>
          </button>
          </>)}

          {/* Add Customer Button - Owner + Engineer dono */}
          <button
            onClick={startAddCustomer}
            disabled={addingMarker || settingTower || drawingCableRoute || measuring || !!editingRouteId}
            className="w-12 h-12 sm:w-14 sm:h-14 rounded-full bg-sky-600 border-4 border-white flex items-center justify-center text-white shadow-2xl shadow-sky-600/50 transition-all hover:bg-sky-500 hover:shadow-2xl hover:shadow-sky-600/60 hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950 animate-pulse"
            title={addingCustomer ? "Cancel adding Customer" : "Add Customer"}
            aria-label={addingCustomer ? "Cancel adding Customer" : "Add Customer"}
            aria-pressed={addingCustomer}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
              <path d="M3 10.5 12 3l9 7.5" />
              <path d="M5 9.5V21h14V9.5" />
              <path d="M12 11v6M9 14h6" />
            </svg>
          </button>

          {/* Pole/Joint Button - Owner + Engineer dono */}
          <button
            onClick={startAddMapPoint}
            disabled={addingMarker || settingTower || drawingCableRoute || measuring || !!editingRouteId || addingCustomer}
            className={`w-12 h-12 sm:w-14 sm:h-14 rounded-full border-4 flex items-center justify-center text-white shadow-2xl transition-all hover:scale-110 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-400 focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950 animate-pulse ${addingMapPoint ? "bg-orange-500 border-yellow-200 shadow-orange-500/70 ring-4 ring-orange-300/70 scale-110" : "bg-slate-600 border-white shadow-slate-600/50 hover:bg-slate-500"}`}
            title={addingMapPoint ? "Cancel Pole/Joint" : "Pole / Joint dalo"}
            aria-label={addingMapPoint ? "Cancel Pole/Joint" : "Pole / Joint dalo"}
            aria-pressed={addingMapPoint}
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0">
              <path d="M12 3v18" />
              <path d="M5 6h14" />
              <path d="M7 10h10" />
              <circle cx="12" cy="17" r="2.4" fill="currentColor" stroke="none" />
            </svg>
          </button>

          {/* Customer drop line chalu/band */}
          {customers.length > 0 && (
            <button
              onClick={() => setShowCustomerLines((prev) => !prev)}
              className={`min-h-10 rounded-full border-2 px-3 text-xs font-extrabold shadow-xl transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-sky-400 ${
                showCustomerLines
                  ? "border-white bg-sky-700 text-white"
                  : "border-slate-500 bg-slate-900/90 text-slate-300"
              }`}
              title={showCustomerLines ? "Customer line band karo" : "Customer line chalu karo"}
              aria-pressed={showCustomerLines}
            >
              {showCustomerLines ? "Line ON" : "Line OFF"}
            </button>
          )}
        </div>
      )}

      {/* Mobile search: DP / Tower / Cable dhundho (sample 2) */}
      {!measuring && !drawingCableRoute && !addingMarker && !settingTower && !addingCustomer && !addingMapPoint && !showForm && !showTowerForm && !showCableRouteForm && !showMeasureSaveForm && !showCustomerForm && !editingRouteId && (
        <div
          className="fixed left-3 right-[76px] top-[72px] z-[870] sm:hidden"
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              setSearchFocused(false);
            }
          }}
        >
          <div className="relative">
            <span aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg text-emerald-900/60 dark:text-emerald-100/70">
              ⌕
            </span>
            <input
              type="search"
              value={mapSearch}
              onChange={(event) => setMapSearch(event.target.value)}
              onFocus={() => setSearchFocused(true)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && mapSearchResults[0]) {
                  event.preventDefault();
                  selectSearchResult(mapSearchResults[0]);
                }
                if (event.key === "Escape") {
                  setMapSearch("");
                  setSearchFocused(false);
                  event.currentTarget.blur();
                }
              }}
              placeholder="DP / Tower / Cable / Customer khojo"
              aria-label="DP, Tower, Cable ya Customer dhundho"
              autoComplete="off"
              enterKeyHint="search"
              className="min-h-12 w-full rounded-full border border-emerald-900/15 bg-white/95 py-3 pl-10 pr-10 text-base font-medium text-emerald-950 shadow-xl shadow-black/20 outline-none backdrop-blur-md placeholder:text-emerald-900/45 focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/30 dark:border-white/15 dark:bg-emerald-950/95 dark:text-emerald-50 dark:placeholder:text-emerald-100/45"
            />
            {mapSearch && (
              <button
                type="button"
                aria-label="Search saaf karo"
                onClick={() => setMapSearch("")}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-lg font-bold text-emerald-900/60 hover:bg-emerald-900/10 dark:text-emerald-100/70 dark:hover:bg-white/10"
              >
                ×
              </button>
            )}
          </div>

          {searchFocused && (
            <div className="mt-2 max-h-[50dvh] overflow-y-auto rounded-3xl border border-emerald-900/10 bg-white/95 p-1.5 shadow-2xl shadow-black/25 backdrop-blur-md dark:border-white/10 dark:bg-emerald-950/95">
              {mapSearchResults.length > 0 ? (
                mapSearchResults.map((result) => (
                  <button
                    key={result.key}
                    type="button"
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => selectSearchResult(result)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover:bg-emerald-900/10 focus:bg-emerald-900/10 focus:outline-none dark:hover:bg-white/10 dark:focus:bg-white/10"
                  >
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-extrabold ${
                      result.kind === "dp"
                        ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-200"
                        : result.kind === "tower"
                          ? "bg-amber-500/20 text-amber-800 dark:text-amber-200"
                          : result.kind === "customer"
                            ? "bg-sky-500/20 text-sky-800 dark:text-sky-200"
                            : "bg-orange-500/20 text-orange-800 dark:text-orange-200"
                    }`}>
                      {result.kind === "dp" ? "DP" : result.kind === "tower" ? "Tower" : result.kind === "customer" ? "Customer" : "Cable"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold text-emerald-950 dark:text-emerald-50">{result.title}</span>
                      <span className="block truncate text-xs text-emerald-900/60 dark:text-emerald-100/60">{result.subtitle}</span>
                    </span>
                  </button>
                ))
              ) : (
                <p className="px-4 py-4 text-sm font-medium text-emerald-900/70 dark:text-emerald-100/70">
                  Kuch nahi mila. DP number, Tower naam, Cable naam ya Customer naam/ID likho.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Hover jaankari card — hamesha right side, point ke upar kabhi nahi (desktop) */}
      {showHoverCard && (
        <div className="pointer-events-none fixed right-[104px] top-24 z-[860] hidden w-[300px] rounded-2xl border border-slate-700 bg-slate-900 p-4 shadow-2xl shadow-black/50 sm:block">
          {hoverDp && (
            <>
              <p className="text-base font-bold text-white">{hoverDp.dp_number}</p>
              <div className="mt-2 space-y-1 text-sm text-slate-300">
                <p>Franchise: <span className={hoverDp.franchise === "GTPL" ? "font-semibold text-emerald-400" : "font-semibold text-amber-400"}>{hoverDp.franchise}</span></p>
                <p>Cable: {hoverDp.cable?.name || "Unknown"}</p>
                <p>Input Core: {hoverDp.input_core_no}</p>
                <p>Power: {hoverDp.power_dbm} dBm</p>
                <p>Splitter: {hoverDp.outputs.length > 0 ? `1x${hoverDp.outputs.length}` : "Nahi laga"}</p>
                <p>Output: {dpOutputHisaab(hoverDp, customers).bhare} bhare, {dpOutputHisaab(hoverDp, customers).khaali} khaali</p>
                {hoverDp.outputs.map((o) => (
                  <p key={o.id}>Output {o.output_no} · {o.colour} · {o.power_dbm} dBm</p>
                ))}
              </div>
              <p className="mt-3 text-xs font-semibold text-slate-400">Click karo — poori jaankari side panel mein khulegi.</p>
            </>
          )}
          {hoverTower && (
            <>
              <p className="text-base font-bold text-white">{hoverTower.name}</p>
              <div className="mt-2 space-y-1 text-sm text-slate-300">
                <p>Franchise: <span className={hoverTower.franchise === "GTPL" ? "font-semibold text-emerald-400" : "font-semibold text-amber-400"}>{hoverTower.franchise}</span></p>
                <p>Type: Tower / Main Point</p>
                <p>Lat: {hoverTower.latitude.toFixed(6)}</p>
                <p>Lng: {hoverTower.longitude.toFixed(6)}</p>
              </div>
              <p className="mt-3 text-xs font-semibold text-slate-400">Click karo — poori jaankari side panel mein khulegi.</p>
            </>
          )}
          {hoverCustomer && (
            <>
              <p className="text-base font-bold text-white">{hoverCustomer.name}</p>
              <div className="mt-2 space-y-1 text-sm text-slate-300">
                {hoverCustomer.user_id && <p>User ID: {hoverCustomer.user_id}</p>}
                <p>Franchise: <span className={hoverCustomer.franchise === "GTPL" ? "font-semibold text-emerald-400" : "font-semibold text-amber-400"}>{hoverCustomer.franchise}</span></p>
                <p>DP: {dps.find((dp) => dp.id === hoverCustomer.dp_id)?.dp_number || "DP nahi judi"}</p>
                {hoverCustomer.power_dbm != null && <p>Power: {hoverCustomer.power_dbm} dBm</p>}
                <p>Expiry: {formatCustomerExpiry(hoverCustomer.expiry_date)}</p>
                {hoverCustomer.route_length_meters != null && <p>Cable line: {hoverCustomer.route_length_meters} m</p>}
              </div>
              <p className="mt-3 text-xs font-semibold text-slate-400">Click karo — poori jaankari side panel mein khulegi. Right-click se Measure milega.</p>
            </>
          )}
          {hoverMapPoint && (
            <>
              <p className="text-base font-bold text-white">{mapPointLabel(hoverMapPoint)}</p>
              <div className="mt-2 space-y-1 text-sm text-slate-300">
                <p>Type: {hoverMapPoint.kind === "pole" ? "Pole" : "Joint"}</p>
                {hoverMapPoint.core_no != null && <p>Core: {hoverMapPoint.core_no}</p>}
                {hoverMapPoint.core_colour && (
                  <p className="flex items-center gap-2">
                    Core colour:
                    <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full border border-white/60" style={{ backgroundColor: coreColourInfo(hoverMapPoint.core_colour)?.hex || "#94a3b8" }} />
                    <span className="font-semibold text-white">{hoverMapPoint.core_colour}</span>
                  </p>
                )}
                {hoverMapPoint.note && <p>Note: {hoverMapPoint.note}</p>}
              </div>
              <p className="mt-3 text-xs font-semibold text-slate-400">Click karo — poori jaankari side panel mein khulegi. Right-click se Measure milega.</p>
            </>
          )}
          {hoverRoute && (
            <>
              <p className="text-base font-bold text-white">Cable Line · {hoverRoute.length_meters} m</p>
              <div className="mt-2 space-y-1 text-sm text-slate-300">
                <p>{getRouteEndpointLabel(hoverRoute, "source")} se {getRouteEndpointLabel(hoverRoute, "target")} tak</p>
                <p>Cable: {hoverRoute.cableName}</p>
                <p>Franchise: <span className={hoverRoute.franchise === "GTPL" ? "font-semibold text-emerald-400" : "font-semibold text-amber-400"}>{hoverRoute.franchise}</span></p>
              </div>
              {isOwner && (
                <p className="mt-3 text-xs font-semibold text-emerald-300">Line ya meter wale dabbe par click karo — Edit / Extend / Delete milega.</p>
              )}
            </>
          )}
        </div>
      )}

      {/* Customer cable line draft card — desktop right side, mobile neeche */}
      {customerRouteDraft && isOwner && (
        <div className="fixed z-[900] bg-slate-900 border-slate-800 shadow-2xl shadow-black/50 flex flex-col animate-slide-in-right inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] max-h-[52dvh] overflow-y-auto rounded-t-3xl border-t sm:inset-x-auto sm:right-0 sm:top-16 sm:bottom-0 sm:max-h-none sm:w-[340px] sm:rounded-none sm:border-l sm:border-t-0">
          <div className="flex items-center justify-between p-3 sm:p-4 border-b border-slate-800 flex-shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <span className="px-2 py-1 rounded text-xs font-semibold bg-sky-500/20 text-sky-400 border border-sky-500/30">
                Cable Line
              </span>
              <h3 className="text-lg font-semibold text-white truncate">
                {customers.find((c) => c.id === customerRouteDraft.customerId)?.name || "Customer"}
              </h3>
            </div>
            <button onClick={cancelCustomerRouteDraft} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors" aria-label="Close cable line">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>
          <div className="p-3 sm:p-4 space-y-3">
            <p className="text-sm leading-relaxed text-slate-300">
              {customerRouteDraft.mode === "draw" &&
                "DP se ghar tak cable jis road/pole se gaya hai, wahan-wahan map par click karke points daalo. Pehla point DP hai, aakhri point ghar hai."}
              {customerRouteDraft.mode === "extend" &&
                "Map par click karke naye points jodo, ghar wale sire se pehle judenge. Line par click se bhi point jud jayega."}
              {customerRouteDraft.mode === "edit" &&
                "Beech wale points kheenchkar sahi jagah karo. Line par click se naya point, point par right-click se point hat jayega."}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
                <p className="text-xs text-slate-500 uppercase tracking-wide">Lambai</p>
                <p className="mt-0.5 text-base font-bold text-white">{routeLengthMeters(customerRouteDraft.coordinates)} m</p>
              </div>
              <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
                <p className="text-xs text-slate-500 uppercase tracking-wide">Points</p>
                <p className="mt-0.5 text-base font-bold text-white">{customerRouteDraft.coordinates.length}</p>
              </div>
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={undoCustomerRouteDraft}
                disabled={customerRouteDraft.history.length === 0}
                className="min-h-12 flex-1 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white disabled:opacity-50"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={cancelCustomerRouteDraft}
                className="min-h-12 flex-1 rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white"
              >
                Cancel
              </button>
            </div>
            <button
              type="button"
              onClick={saveCustomerRoute}
              disabled={isSubmitting || customerRouteDraft.coordinates.length < 2}
              className="min-h-12 w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-sky-500 disabled:opacity-50"
            >
              {isSubmitting ? "Save ho raha hai..." : "Cable line save karo"}
            </button>
          </div>
        </div>
      )}

      {/* Measure tool side panel - desktop par right side, mobile par neeche wala card.
          Save form khula ho to ye chhup jata hai, ek samay par ek hi panel dikhta hai. */}
      {measuring && isOwner && !showMeasureSaveForm && (
        <div className="fixed z-[900] bg-slate-900 border-slate-800 shadow-2xl shadow-black/50 flex flex-col animate-slide-in-right inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] max-h-[44dvh] overflow-y-auto rounded-t-3xl border-t sm:inset-x-auto sm:right-0 sm:top-16 sm:bottom-0 sm:max-h-none sm:w-[340px] sm:rounded-none sm:border-l sm:border-t-0">
          {/* Header */}
          <div className="flex items-center justify-between p-3 sm:p-4 border-b border-slate-800 flex-shrink-0">
            <div className="flex items-center gap-3">
              <span className="px-2 py-1 rounded text-xs font-semibold bg-violet-500/20 text-violet-400 border border-violet-500/30">
                Measure
              </span>
              <h3 className="text-lg font-semibold text-white">Measure Distance</h3>
            </div>
            <button onClick={cancelMeasure} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors" aria-label="Close measure">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Dynamic step-by-step guide */}
          <div className="p-3 sm:p-4 border-b border-slate-800 flex-shrink-0 bg-slate-900/50">
            <div className="flex items-center gap-2 text-white">
              <div className="flex-1 text-center">
                {measurePoints.length === 0 && (
                  <span className="font-medium text-sm">🟢 Point 1: Tower chuno (click on a Tower)</span>
                )}
                {measurePoints.length === 1 && (
                  <span className="font-medium text-sm">🟣 Point 2: Road point jodo (click on map for intermediate points)</span>
                )}
                {measurePoints.length >= 2 && (
                  <span className="font-medium text-sm">🔴 Last Point: DP chuno (click on a DP to finish)</span>
                )}
              </div>
              <span className="w-6 h-6 rounded-full bg-violet-500 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                {measurePoints.length === 0 ? '1' : measurePoints.length + 1}
              </span>
            </div>
          </div>

          {/* Stats row */}
          <div className="p-3 sm:p-4 border-b border-slate-800 flex-shrink-0 bg-slate-900/50">
            {measurePoints.length > 0 && (
              <div className="flex items-center gap-2 text-xs flex-wrap justify-center">
                <span className="px-2 py-1 bg-violet-500/20 border border-violet-500/30 rounded text-violet-300 font-mono">
                  Points: {measurePoints.length}
                </span>
                <span className="px-2 py-1 bg-violet-500/20 border border-violet-500/30 rounded text-violet-300 font-mono">
                  Segments: {measureSegments.length}
                </span>
                <span className="px-2 py-1 bg-violet-600 text-white font-mono rounded">
                  Total: {totalMeasureLength.toLocaleString()} m
                </span>
              </div>
            )}
            {measurePoints.length === 0 && (
              <p className="text-sm text-slate-400 text-center">Click on a Tower to start measuring</p>
            )}
          </div>

          {/* Point list with labels */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
            {measurePoints.length > 0 && (
              <>
                <p className="text-xs font-medium text-slate-400">Points:</p>
                {measurePointLabels.map((label, index) => (
                  <div key={index} className="flex items-center gap-2 text-xs text-slate-300 py-1.5 px-2 rounded-lg bg-slate-800/50 hover:bg-slate-800 transition-colors">
                    <span className="w-6 h-6 rounded-full bg-violet-500 text-white text-xs font-bold flex items-center justify-center flex-shrink-0">
                      {index + 1}
                    </span>
                    <span className="truncate flex-1">
                      {label.type === 'tower' && (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="mr-1 inline-block align-[-2px]" aria-hidden="true">
                          <circle cx="12" cy="6.5" r="1.4" fill="currentColor" stroke="none" />
                          <path d="M8.8 3.8a4.6 4.6 0 0 0 0 5.4M15.2 3.8a4.6 4.6 0 0 1 0 5.4" />
                          <path d="M12 8.5 6.8 21M12 8.5l5.2 12.5" />
                          <path d="M9.6 14.5h4.8M8.4 17.8h7.2" />
                        </svg>
                      )}
                      {label.type === 'dp' && '📍 '}
                      {label.type === 'road' && '🛣️ '}
                      {label.type === 'customer' && '🏠 '}
                      {label.name} ({label.type.toUpperCase()})
                    </span>
                    {index === measurePoints.length - 1 && (
                      <span className="text-xs text-violet-400 font-medium">Last</span>
                    )}
                  </div>
                ))}
              </>
            )}
            {measurePoints.length === 0 && (
              <div className="text-center py-3 sm:py-8 text-slate-500">
                <p className="text-sm">No points added yet</p>
                <p className="text-xs mt-1">Click on a Tower to start</p>
              </div>
            )}
          </div>

          {/* Action buttons */}
          <div className="sticky bottom-0 z-10 grid grid-cols-2 gap-2 border-t border-slate-800 bg-slate-900/95 p-3 backdrop-blur sm:static sm:block sm:space-y-2 sm:bg-transparent sm:p-4 sm:backdrop-blur-0">
            {measurePoints.length > 0 && (
              <button
                onClick={undoMeasure}
                className="min-h-11 w-full px-3 py-2.5 bg-amber-600 text-white text-sm font-semibold rounded-lg hover:bg-amber-500 transition-colors flex items-center justify-center gap-2 sm:px-4"
                title="Undo last point"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M3 7v6h6" />
                  <path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13" />
                </svg>
                Undo Last Point
              </button>
            )}
            {measurePoints.length > 0 && (
              <button
                onClick={clearAllMeasure}
                className="min-h-11 w-full px-3 py-2.5 bg-red-600 text-white text-sm font-semibold rounded-lg hover:bg-red-500 transition-colors flex items-center justify-center gap-2 sm:px-4"
                title="Clear all points"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                </svg>
                Clear All
              </button>
            )}
            {measurePoints.length >= 2 && (
              <button
                onClick={finishMeasure}
                className="col-span-2 min-h-11 w-full px-3 py-2.5 bg-violet-600 text-white text-sm font-semibold rounded-lg hover:bg-violet-500 transition-colors flex items-center justify-center gap-2 sm:col-span-1 sm:px-4"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Save as Cable Route
              </button>
            )}
            <button
              onClick={cancelMeasure}
              className={`${measurePoints.length === 0 ? "col-span-2 sm:col-span-1" : ""} min-h-11 w-full px-3 py-2.5 bg-slate-700 text-slate-300 text-sm font-medium rounded-lg hover:bg-slate-600 hover:text-white transition-colors sm:px-4`}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Main content: Map + Side Panel */}
      <div className="flex-1 flex relative">
        {/* Map - takes remaining space, shifts left when panel open */}
        <div className={`flex-1 relative min-w-0 transition-all duration-300 ${(showForm || showTowerForm || selectedDp || selectedRoute || selectedTower || showMeasureSaveForm || showCustomerForm || selectedCustomer || selectedMapPoint || pendingMapPointLocation) ? 'map-with-panel' : ''} ${measuring && isOwner && !showMeasureSaveForm ? 'sm:mr-[340px]' : ''}`}>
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
            onHoverInfo={setHoverInfo}
            onMarkerContextMenu={(info) => setMarkerMenu(info)}
            onTowerClick={selectTower}
            settingTower={settingTower}
            role={role}
            drawingCableRoute={drawingCableRoute}
            cableRouteSource={cableRouteSource}
            cableRoutePoints={cableRoutePoints}
            selectedRouteId={selectedRoute?.id || null}
            editingRouteId={editingRouteId}
            editingRouteCoords={editingRouteCoords}
            routeEditMode={routeEditMode}
            onRoutePointsChange={handleRoutePointsChange}
            onAddRoutePoint={handleAddRoutePoint}
            onRemoveRoutePoint={handleRemoveRoutePoint}
            measuring={measuring}
            measurePoints={measurePoints}
            measurePointLabels={measurePointLabels}
            measureSegments={measureSegments}
            totalMeasureLength={totalMeasureLength}
            onFinishMeasure={finishMeasure}
            onCancelMeasure={cancelMeasure}
            customers={customerMarkers}
            selectedCustomerId={selectedCustomer?.id || null}
            onCustomerClick={(customerId) => {
              const customer = customers.find((item) => item.id === customerId);
              if (customer) selectCustomer(customer);
            }}
            showCustomerLines={showCustomerLines}
            addingCustomer={addingCustomer}
            customerRouteDraft={customerRouteDraft}
            onCustomerRoutePointMove={moveCustomerRoutePoint}
            onCustomerRoutePointRemove={removeCustomerRoutePoint}
            onCustomerRouteInsertPoint={insertCustomerRoutePoint}
            mapPoints={mapPoints.map((point) => ({
              id: point.id,
              kind: point.kind,
              name: point.name,
              position: [point.latitude, point.longitude] as [number, number],
            }))}
            selectedMapPointId={selectedMapPoint?.id || null}
            onMapPointClick={selectMapPoint}
            addingMapPoint={addingMapPoint}
          />

          {/* Adding marker indicator */}
          {(addingMarker || settingTower) && isOwner && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-amber-500/90 text-slate-900 text-sm font-medium shadow-lg animate-pulse">
              {settingTower ? "Click on map to set Tower location" : "Click on map to place new DP"}
            </div>
          )}

          {addingCustomer && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-sky-500/90 text-slate-900 text-sm font-medium shadow-lg animate-pulse">
              Customer ke ghar par click karo
            </div>
          )}

          {addingMapPoint && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-slate-500/90 text-white text-sm font-medium shadow-lg animate-pulse">
              Map par jagah chuno — Pole ya Joint wahan dalega (band karne ke liye Esc ya button dobara dabao)
            </div>
          )}

          {/* Cable route drawing indicator */}
          {drawingCableRoute && isOwner && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-emerald-500/90 text-slate-900 text-sm font-medium shadow-lg animate-pulse">
              {!cableRouteSource
                ? "Click on a Tower to start cable route"
                : !showCableRouteForm
                  ? "Click on map for route points, then click on a DP to finish"
                  : "Fill cable details in side panel"}
            </div>
          )}


          {/* Drawing route preview line */}
          {drawingCableRoute && cableRoutePoints.length > 0 && (
            <svg className="absolute inset-0 pointer-events-none z-30" style={{ width: '100%', height: '100%' }}>
              <polyline
                points={cableRoutePoints.map(([lng, lat]) => {
                  // This needs map projection - we'll handle in Map component instead
                  return `${lng},${lat}`;
                }).join(' ')}
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                strokeDasharray="8,4"
                style={{ color: cableRouteSource?.franchise === 'GTPL' ? '#10b981' : '#f59e0b' }}
              />
            </svg>
          )}

          {/* Loading overlay */}
          {isLoading && (
            <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center z-20">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
            </div>
          )}
        </div>

        {/* Side Panel - Form / Detail / Route / Tower / Measure Save Form */}
        {(showForm || showTowerForm || selectedDp || selectedRoute || selectedTower || showMeasureSaveForm || showCableRouteForm || editingRouteId || showCustomerForm || selectedCustomer || selectedMapPoint || pendingMapPointLocation) && (
          <div className="fixed z-[900] flex max-h-[52dvh] animate-slide-in-right flex-col overflow-hidden inset-x-0 bottom-[calc(76px+env(safe-area-inset-bottom))] rounded-t-3xl sm:inset-x-auto sm:top-16 sm:bottom-0 sm:right-0 sm:max-h-none sm:w-[440px] lg:w-[480px] sm:rounded-none">
            <div className="flex h-full min-h-0 flex-col bg-slate-900 border-t border-slate-800 shadow-2xl shadow-black/50 sm:border-l sm:border-t-0">
              {/* Add/Edit DP Form */}
              {showForm && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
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

              {/* Add/Edit Tower Form */}
              {showTowerForm && (pendingTowerLocation || editingTower) && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <TowerForm
                    latitude={editingTower ? editingTower.latitude : pendingTowerLocation![0]}
                    longitude={editingTower ? editingTower.longitude : pendingTowerLocation![1]}
                    onSubmit={handleSaveTower}
                    onCancel={cancelTowerForm}
                    isLoading={isSubmitting}
                    initialData={editingTower}
                    isEditing={!!editingTower}
                  />
                </div>
              )}

              {/* Cable Route Form */}
              {showCableRouteForm && cableRouteSource && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <CableRouteForm
                    cables={cables}
                    onSubmit={handleSaveCableRoute}
                    onCancel={cancelCableRouteForm}
                    isLoading={isSubmitting}
                    initialData={cableRouteFormData}
                    sourceFranchise={cableRouteSource.franchise as "GTPL" | "RADINET"}
                  />
                </div>
              )}

              {/* Measure Save Form */}
              {showMeasureSaveForm && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <MeasureSaveForm
                    measurePoints={measurePoints}
                    measurePointLabels={measurePointLabels}
                    totalLength={totalMeasureLength}
                    cables={cables}
                    towers={towers}
                    dps={dps}
                    onSubmit={handleSaveMeasureRoute}
                    onCancel={cancelMeasureForm}
                    isLoading={isSubmitting}
                  />
                </div>
              )}

              {/* Edit Cable Route Panel */}
              {editingRouteId && editingRoute && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <EditCableRoutePanel
                    route={editingRoute}
                    cables={cables}
                    towers={towers}
                    dps={dps}
                    onSubmit={saveEditRoute}
                    onCancel={cancelEditRoute}
                    onUndo={undoRouteEdit}
                    canUndo={routeEditHistory.length > 0}
                    onRemovePoint={(index) => handleRemoveRoutePoint(editingRoute.id, index)}
                    mode={routeEditMode || "edit"}
                    extendEnd={extendRouteEnd}
                    extendEndLabel={
                      extendRouteEnd ? getRouteEndpointLabel(editingRoute, extendRouteEnd) : ""
                    }
                    liveLengthMeters={
                      editingRouteCoords
                        ? calculateTotalLength(calculateSegmentLengths(editingRouteCoords))
                        : editingRoute.length_meters
                    }
                    isLoading={isSubmitting}
                    initialData={editRouteFormData}
                    coordinates={editingRouteCoords}
                    sourceFranchise={editingRoute.franchise as "GTPL" | "RADINET"}
                  />
                </div>
              )}

              {/* DP Detail Panel */}
              {selectedDp && !showForm && !selectedRoute && !selectedTower && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <DPDetailPanel
                    dp={selectedDp}
                    customers={customers}
                    onClose={closeDetail}
                    onEdit={() => {
                      if (selectedDp) startEditDp(selectedDp);
                    }}
                    onDelete={() => {
                      if (selectedDp) requestDeleteDp(selectedDp.id);
                    }}
                    onMeasure={() => {
                      if (selectedDp) startMeasureFromPoint("dp", selectedDp);
                    }}
                    isDeleting={isDeleting === selectedDp?.id}
                  />
                </div>
              )}

              {/* Cable Route Detail Panel */}
              {selectedRoute && !showForm && !selectedDp && !selectedTower && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <RouteDetailPanel
                    route={selectedRoute}
                    onClose={closeDetail}
                    cables={cables}
                    towers={towers}
                    dps={dps}
                    onEdit={() => {
                      if (selectedRoute) startEditRoute(selectedRoute);
                    }}
                    onExtend={(end) => {
                      if (selectedRoute) startExtendRoute(selectedRoute, end);
                    }}
                    onDelete={() => {
                      if (selectedRoute) requestDeleteRoute(selectedRoute.id);
                    }}
                    isDeleting={isDeleting === selectedRoute.id}
                    isOwner={isOwner}
                  />
                </div>
              )}

              {/* Add/Edit Customer Form */}
              {showCustomerForm && (pendingCustomerLocation || editingCustomer) && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <CustomerForm
                    latitude={editingCustomer ? editingCustomer.latitude : pendingCustomerLocation![0]}
                    longitude={editingCustomer ? editingCustomer.longitude : pendingCustomerLocation![1]}
                    dps={dps}
                    customers={customers}
                    initialData={editingCustomer}
                    onSubmit={handleSaveCustomer}
                    onCancel={cancelCustomerForm}
                    isLoading={isSubmitting}
                  />
                </div>
              )}

              {/* Customer Detail Panel */}
              {selectedCustomer && !showCustomerForm && !showForm && !selectedDp && !selectedRoute && !selectedTower && !customerRouteDraft && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <CustomerDetailPanel
                    customer={selectedCustomer}
                    dpNumber={dps.find((dp) => dp.id === selectedCustomer.dp_id)?.dp_number || null}
                    onClose={closeDetail}
                    onEdit={() => startEditCustomer(selectedCustomer)}
                    onDelete={() => requestDeleteCustomer(selectedCustomer.id)}
                    isDeleting={isDeleting === selectedCustomer.id}
                    isOwner={isOwner}
                    onMeasure={() => startMeasureFromPoint("customer", selectedCustomer)}
                    onDrawRoute={() => startCustomerRouteDraft(selectedCustomer, "draw")}
                    onEditRoute={() => startCustomerRouteDraft(selectedCustomer, "edit")}
                    onExtendRoute={() => startCustomerRouteDraft(selectedCustomer, "extend")}
                    onDeleteRoute={() => requestDeleteCustomerRoute(selectedCustomer)}
                  />
                </div>
              )}

              {/* Pole / Joint Panel */}
              {(selectedMapPoint || pendingMapPointLocation) && !showForm && !showCustomerForm && !selectedDp && !selectedRoute && !selectedTower && !selectedCustomer && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <MapPointPanel
                    point={selectedMapPoint}
                    latitude={selectedMapPoint ? selectedMapPoint.latitude : pendingMapPointLocation![0]}
                    longitude={selectedMapPoint ? selectedMapPoint.longitude : pendingMapPointLocation![1]}
                    isOwner={isOwner}
                    isLoading={isSubmitting}
                    isDeleting={isDeleting === selectedMapPoint?.id}
                    onSave={handleSaveMapPoint}
                    onDelete={requestDeleteMapPoint}
                    onClose={closeDetail}
                  />
                </div>
              )}

              {/* Tower Detail Panel */}
              {selectedTower && !showForm && !selectedDp && !selectedRoute && (
                <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                  <TowerDetailPanel
                    tower={selectedTower}
                    onClose={closeDetail}
                    onEdit={() => {
                      if (selectedTower) handleEditTower(selectedTower);
                    }}
                    onDelete={() => {
                      if (selectedTower) requestDeleteTower(selectedTower.id);
                    }}
                    onMeasure={() => {
                      if (selectedTower) startMeasureFromPoint("tower", selectedTower);
                    }}
                    isOwner={isOwner}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* DP/Tower right-click menu — Measure from here + View Info */}
        {markerMenu && (
          <>
            <div
              className="fixed inset-0 z-[1040]"
              onClick={() => setMarkerMenu(null)}
              onContextMenu={(event) => {
                event.preventDefault();
                setMarkerMenu(null);
              }}
            />
            <div
              className="fixed z-[1050] w-60 overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/60"
              style={{
                left: Math.max(8, Math.min(markerMenu.x, (typeof window !== "undefined" ? window.innerWidth : 1024) - 248)),
                top: Math.max(8, Math.min(markerMenu.y, (typeof window !== "undefined" ? window.innerHeight : 768) - 170)),
              }}
              role="menu"
            >
              <p className="border-b border-slate-800 px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-slate-400">
                {markerMenu.kind === "dp"
                  ? dps.find((item) => item.id === markerMenu.id)?.dp_number || "DP"
                  : markerMenu.kind === "customer"
                    ? customers.find((item) => item.id === markerMenu.id)?.name || "Customer"
                    : markerMenu.kind === "map-point"
                      ? (() => { const p = mapPoints.find((item) => item.id === markerMenu.id); return p ? mapPointLabel(p) : "Pole / Joint"; })()
                      : towers.find((item) => item.id === markerMenu.id)?.name || "Tower"}
              </p>
              {isOwner && (
                <button
                  type="button"
                  onClick={measureFromMenu}
                  className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-base font-bold text-white transition-colors hover:bg-violet-600"
                >
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-violet-600 text-sm font-extrabold text-white">M</span>
                  Measure from here
                </button>
              )}
              <button
                type="button"
                onClick={viewInfoFromMenu}
                className="flex min-h-12 w-full items-center gap-3 px-4 py-3 text-left text-base font-bold text-white transition-colors hover:bg-slate-800"
              >
                <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-sm font-extrabold text-white">i</span>
                View Info
              </button>
            </div>
          </>
        )}

        {/* In-page delete confirmation (native window.confirm nahi) */}
        {deleteConfirm && isOwner && (
          <div
            className="fixed inset-0 z-[1100] flex items-center justify-center bg-slate-950/70 p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-confirm-title"
            onClick={() => {
              if (!isDeleting) setDeleteConfirm(null);
            }}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-red-500/40 bg-slate-900 p-5 shadow-2xl shadow-black/60"
              onClick={(event) => event.stopPropagation()}
            >
              <h3 id="delete-confirm-title" className="text-xl font-bold text-white">
                {deleteConfirm.title}
              </h3>
              <div className="mt-4 space-y-2 rounded-xl border border-slate-700 bg-slate-800/70 p-4">
                {deleteConfirm.details.map((detail) => (
                  <p key={detail} className="text-base font-semibold leading-snug text-white">
                    {detail}
                  </p>
                ))}
              </div>
              <p className="mt-4 text-sm leading-relaxed text-red-200">{deleteConfirm.warning}</p>
              <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  disabled={!!isDeleting}
                  className="min-h-12 rounded-xl bg-slate-800 px-4 py-3 text-base font-bold text-white ring-1 ring-slate-600 transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  disabled={!!isDeleting}
                  className="min-h-12 rounded-xl bg-red-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isDeleting ? "Delete ho raha hai..." : "Delete karo"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Error/Success toast */}
        {(error || successMessage) && (
          <div className="fixed bottom-[calc(84px+env(safe-area-inset-bottom))] left-4 right-4 z-50 px-4 py-3 rounded-lg border text-sm shadow-lg animate-slide-up sm:left-auto sm:bottom-4 sm:right-[360px] lg:right-[440px]"
            style={{
              backgroundColor: error ? "rgba(239, 68, 68, 0.2)" : "rgba(16, 185, 129, 0.2)",
              borderColor: error ? "rgba(239, 68, 68, 0.3)" : "rgba(16, 185, 129, 0.3)",
              color: error ? "#f87171" : "#34d399"
            }}
          >
            {error || successMessage}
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
  onExtend: (end: "source" | "target") => void;
  onDelete: () => void;
  isDeleting: boolean;
  isOwner: boolean;
}

function RouteDetailPanel({ route, onClose, cables, towers, dps, onEdit, onExtend, onDelete, isDeleting, isOwner }: RouteDetailPanelProps) {
  const [showExtendChoices, setShowExtendChoices] = useState(false);
  const sourceTower = route.source_type === "tower"
    ? towers.find(t => t.id === route.source_id)
    : null;
  const sourceDp = route.source_type === "dp"
    ? dps.find(d => d.id === route.source_id)
    : null;
  const targetDp = dps.find(d => d.id === route.target_id);
  const cable = cables.find(c => c.id === route.cable_id);
  const coreNumber = route.core_number || route.route_geometry.core_number || targetDp?.input_core_no || 1;
  const fromLabel = route.source_type === "tower"
    ? `Tower: ${sourceTower?.name || "Tower"}`
    : `DP: ${sourceDp?.dp_number || "DP"}`;
  const toLabel = targetDp ? `DP: ${targetDp.dp_number}` : "DP";

  return (
    <div className="flex min-h-0 flex-1 flex-col min-w-0 animate-slide-in-right">
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`px-2 py-1 rounded text-xs font-semibold shrink-0 ${
            route.franchise === "GTPL"
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
              : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
          }`}>
            {route.franchise}
          </span>
          <h3 className="text-lg font-semibold text-white truncate">Cable Line</h3>
        </div>
        <button onClick={onClose} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0" aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-3">
          <p className="text-xs font-medium text-slate-400">Line kahan se kahan tak</p>
          <p className="mt-1 text-base font-semibold leading-snug text-white">
            {fromLabel} <span className="text-slate-400">se</span> {toLabel} <span className="text-slate-400">tak</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <DetailItem label="Cable" value={cable?.name || route.cableName || "Unknown"} />
          <DetailItem label="Core" value={`Core ${coreNumber}`} />
          <DetailItem label="Lambai" value={`${route.length_meters} m`} />
          <DetailItem label="Points" value={`${route.route_geometry.coordinates.length}`} />
        </div>

        {isOwner && (
          <div className="sticky bottom-0 z-10 -mx-4 space-y-3 border-t border-slate-800 bg-white/95 px-4 pb-1 pt-4 backdrop-blur dark:bg-slate-900/95 sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:pb-0 sm:backdrop-blur-0 dark:sm:bg-transparent">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">Is line ke saath kya karna hai?</p>
            <button
              type="button"
              onClick={onEdit}
              className="min-h-12 w-full rounded-xl bg-blue-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-blue-500"
            >
              Edit Line
            </button>
            <button
              type="button"
              onClick={() => setShowExtendChoices((prev) => !prev)}
              aria-expanded={showExtendChoices}
              className="min-h-12 w-full rounded-xl bg-emerald-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-emerald-500"
            >
              Extend Line
            </button>
            {showExtendChoices && (
              <div className="space-y-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                <p className="text-sm font-medium text-emerald-100">Line kis taraf se aage badhani hai?</p>
                <button
                  type="button"
                  onClick={() => onExtend("source")}
                  className="min-h-12 w-full rounded-lg bg-slate-900 px-4 py-3 text-left text-sm font-semibold text-white ring-1 ring-emerald-500/40 transition-colors hover:bg-slate-800"
                >
                  {fromLabel} taraf se badhao
                </button>
                <button
                  type="button"
                  onClick={() => onExtend("target")}
                  className="min-h-12 w-full rounded-lg bg-slate-900 px-4 py-3 text-left text-sm font-semibold text-white ring-1 ring-emerald-500/40 transition-colors hover:bg-slate-800"
                >
                  {toLabel} taraf se badhao
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onDelete}
              disabled={isDeleting}
              className="min-h-12 w-full rounded-xl bg-red-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isDeleting ? "Delete ho rahi hai..." : "Delete Line"}
            </button>
          </div>
        )}

        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs text-slate-500">
            Created: {new Date(route.created_at).toLocaleString()}
          </p>
        </div>
      </div>

      {!isOwner && (
        <div className="flex gap-3 p-4 border-t border-slate-800 bg-slate-900/50 flex-shrink-0">
          <button onClick={onClose} className="min-h-12 w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-3 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white">
            Close
          </button>
        </div>
      )}
    </div>
  );
}

// Edit / Extend Cable Route Panel Component
interface EditCableRoutePanelProps {
  route: CableRoute;
  cables: Cable[];
  towers: Tower[];
  dps: DP[];
  onSubmit: (data: { cableId: string; coreNumber: number }) => void;
  onCancel: () => void;
  onUndo: () => void;
  canUndo: boolean;
  onRemovePoint: (index: number) => void;
  mode: "edit" | "extend";
  extendEnd: "source" | "target" | null;
  extendEndLabel: string;
  liveLengthMeters: number;
  isLoading: boolean;
  initialData?: { cableId: string; coreNumber: number } | null;
  coordinates: [number, number][] | null;
  sourceFranchise: "GTPL" | "RADINET";
}

function EditCableRoutePanel({
  route,
  cables,
  towers,
  dps,
  onSubmit,
  onCancel,
  onUndo,
  canUndo,
  onRemovePoint,
  mode,
  extendEnd,
  extendEndLabel,
  liveLengthMeters,
  isLoading,
  initialData,
  coordinates,
  sourceFranchise,
}: EditCableRoutePanelProps) {
  // Maujooda cable hamesha list mein rakho — Tower RADINET + DP GTPL jaisi
  // mili-juli line par cable ki franchise route se alag ho sakti hai.
  const filteredCables = cables.filter(c => c.franchise === sourceFranchise || c.id === route.cable_id);
  const [cableId, setCableId] = useState(initialData?.cableId || route.cable_id || "");
  const [coreNumber, setCoreNumber] = useState(initialData?.coreNumber || 1);

  const selectedCable = filteredCables.find(c => c.id === cableId) || filteredCables[0];
  const coreIsValid = !!selectedCable && Number.isInteger(coreNumber) && coreNumber >= 1 && coreNumber <= selectedCable.core_count;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cableId || !coreIsValid) return;
    onSubmit({ cableId, coreNumber });
  };

  const sourceTower = route.source_type === "tower"
    ? towers.find(t => t.id === route.source_id)
    : null;
  const sourceDp = route.source_type === "dp"
    ? dps.find(d => d.id === route.source_id)
    : null;
  const targetDp = dps.find(d => d.id === route.target_id);
  const fromLabel = route.source_type === "tower"
    ? `Tower: ${sourceTower?.name || "Tower"}`
    : `DP: ${sourceDp?.dp_number || "DP"}`;
  const toLabel = targetDp ? `DP: ${targetDp.dp_number}` : "DP";
  const pointCount = coordinates?.length || 0;

  return (
    <div className="flex-1 flex flex-col animate-slide-in-right">
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`px-2 py-1 rounded text-xs font-semibold shrink-0 ${
            sourceFranchise === "GTPL"
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
              : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
          }`}>
            {sourceFranchise}
          </span>
          <h3 className="text-lg font-semibold text-white truncate">
            {mode === "extend" ? "Extend Line" : "Edit Line"}
          </h3>
        </div>
        <button onClick={onCancel} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0" aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-3">
          <p className="text-sm font-semibold text-white">{fromLabel} se {toLabel} tak</p>
          <p className="mt-2 text-sm leading-relaxed text-slate-300">
            {mode === "extend"
              ? `${extendEndLabel || (extendEnd === "source" ? fromLabel : toLabel)} taraf se line aage badh rahi hai. Map par ek-ek karke naye point click karo. Galat point lage to Undo dabao.`
              : "Map par point ko drag karke hilao. Line par click karke naya point jodo. Beech wala point neeche wale button se ya right-click se hatao. Galti ho to Undo dabao."}
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-slate-900/70 px-2 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Purani</p>
              <p className="font-mono text-sm font-bold text-slate-200">{route.length_meters} m</p>
            </div>
            <div className="rounded-lg bg-emerald-500/15 px-2 py-2 ring-1 ring-emerald-500/30">
              <p className="text-[11px] uppercase tracking-wide text-emerald-300">Abhi</p>
              <p className="font-mono text-sm font-bold text-emerald-200">{liveLengthMeters} m</p>
            </div>
            <div className="rounded-lg bg-slate-900/70 px-2 py-2">
              <p className="text-[11px] uppercase tracking-wide text-slate-500">Points</p>
              <p className="font-mono text-sm font-bold text-slate-200">{pointCount}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo || isLoading}
            className="mt-3 min-h-12 w-full rounded-xl bg-amber-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Undo — ek kadam peeche
          </button>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">Cable *</label>
          <select
            value={cableId}
            onChange={(e) => {
              const nextCableId = e.target.value;
              setCableId(nextCableId);
              const nextCable = filteredCables.find(c => c.id === nextCableId);
              if (nextCable && coreNumber > nextCable.core_count) {
                setCoreNumber(nextCable.core_count);
              }
            }}
            className="min-h-12 w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            required
          >
            {filteredCables.map(cable => (
              <option key={cable.id} value={cable.id}>
                {cable.name} ({cable.core_count} cores, {cable.franchise})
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
            onChange={(e) => setCoreNumber(parseInt(e.target.value, 10) || 0)}
            min="1"
            max={selectedCable?.core_count || 999}
            className="min-h-12 w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            required
          />
          <p className={`text-xs ${coreIsValid ? "text-slate-500" : "text-red-400"}`}>
            {selectedCable
              ? `Core 1 se ${selectedCable.core_count} ke beech rakho.`
              : "Pehle cable chuno."}
          </p>
        </div>

        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs font-medium text-slate-400 mb-2">Line ke points ({pointCount})</p>
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
            {coordinates?.map(([lng, lat], i) => {
              const isEndpoint = i === 0 || i === pointCount - 1;
              return (
                <div key={`${i}-${lng}-${lat}`} className="flex items-center gap-2 rounded-lg bg-slate-800/60 px-3 py-2">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-700 font-mono text-xs font-bold text-white">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-300">
                    {isEndpoint
                      ? mode === "extend"
                        ? i === 0
                          ? "Line ka start"
                          : "Line ka end"
                        : i === 0
                          ? fromLabel
                          : toLabel
                      : `Point ${i + 1}`}
                    <span className="block truncate text-[11px] text-slate-500">[{lat.toFixed(6)}, {lng.toFixed(6)}]</span>
                  </span>
                  {!isEndpoint && mode === "edit" && (
                    <button
                      type="button"
                      onClick={() => onRemovePoint(i)}
                      disabled={isLoading || pointCount <= 2}
                      className="min-h-10 shrink-0 rounded-lg bg-red-600/90 px-3 py-2 text-xs font-bold text-white transition-colors hover:bg-red-500 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Hatao
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <p className="text-xs text-slate-500 mt-2">
            {mode === "extend"
              ? "Naya point hatana ho to Undo dabao. Cancel dabane par purani line bilkul waisi hi rahegi."
              : "Pehla aur aakhri point Tower/DP se juda hai, isliye wo delete nahi hoga. Cancel dabane par purani line bilkul waisi hi rahegi."}
          </p>
        </div>

        <div className="sticky bottom-0 z-10 -mx-4 flex gap-3 border-t border-slate-800 bg-slate-900/95 px-4 pb-1 pt-4 backdrop-blur sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:pb-0 sm:backdrop-blur-0">
          <button
            type="button"
            onClick={onCancel}
            disabled={isLoading}
            className="min-h-12 flex-1 rounded-xl bg-slate-800 border border-slate-700 px-4 py-3 text-base font-bold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isLoading || !cableId || filteredCables.length === 0 || !coreIsValid || pointCount < 2}
            className="min-h-12 flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isLoading ? "Save ho raha hai..." : mode === "extend" ? "Save Extended Line" : "Save Line"}
          </button>
        </div>
      </form>
    </div>
  );
}

// Tower Detail Panel Component
interface TowerDetailPanelProps {
  tower: Tower;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onMeasure: () => void;
  isOwner: boolean;
}

function TowerDetailPanel({ tower, onClose, onEdit, onDelete, onMeasure, isOwner }: TowerDetailPanelProps) {
  return (
    <div className="flex min-h-0 flex-1 flex-col min-w-0 animate-slide-in-right">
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

        <div className="border-t border-slate-800 pt-4">
          <PhotoSection kind="tower" id={tower.id} label="Tower" />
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
      <div className="flex flex-col gap-3 p-4 border-t border-slate-800 bg-slate-900/50 flex-shrink-0">
        {isOwner && (
          <button onClick={onMeasure} className="min-h-12 w-full rounded-xl bg-violet-600 px-4 py-3 text-base font-bold text-white transition-colors hover:bg-violet-500">
            Measure from here
          </button>
        )}
        <div className="flex gap-3">
          {isOwner && (
            <button onClick={onEdit} className="min-h-12 flex-1 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-500">
              Edit Tower
            </button>
          )}
          {isOwner && (
            <button onClick={onDelete} className="min-h-12 flex-1 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-red-500">
              Delete Tower
            </button>
          )}
          {!isOwner && (
            <button onClick={onClose} className="min-h-12 w-full rounded-lg bg-slate-800 border border-slate-700 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-700 hover:text-white">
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
    <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700 min-w-0">
      <p className="text-xs text-slate-500 uppercase tracking-wide">{label}</p>
      <p className="text-sm font-medium text-white truncate">{value}</p>
    </div>
  );
}

// Measure Save Form Component
interface MeasureSaveFormProps {
  measurePoints: [number, number][];
  measurePointLabels: { name: string; type: "tower" | "dp" | "road" | "customer" | "pole" | "joint" }[];
  totalLength: number;
  cables: Cable[];
  towers: Tower[];
  dps: DP[];
  onSubmit: (data: { sourceType: "tower" | "dp"; sourceId: string; targetType: "tower" | "dp"; targetId: string; cableId: string; coreNumber: number }) => void;
  onCancel: () => void;
  isLoading: boolean;
}

function MeasureSaveForm({ measurePoints, measurePointLabels, totalLength, cables, towers, dps, onSubmit, onCancel, isLoading }: MeasureSaveFormProps) {
  const [sourceType, setSourceType] = useState<"tower" | "dp">("tower");
  const [sourceId, setSourceId] = useState("");
  const [targetType, setTargetType] = useState<"tower" | "dp">("dp");
  const [targetId, setTargetId] = useState("");
  const [cableId, setCableId] = useState("");
  const [coreNumber, setCoreNumber] = useState(1);
  const [franchise, setFranchise] = useState<"GTPL" | "RADINET">("GTPL");
  const [formError, setFormError] = useState("");
  const [isAutoDetected, setIsAutoDetected] = useState(false);

  // Auto-detect source (first tower) and target (last DP) from measured points
  useEffect(() => {
    if (measurePoints.length >= 2 && measurePointLabels.length === measurePoints.length && !isAutoDetected) {
      // Find first tower point (source)
      const firstTowerIndex = measurePointLabels.findIndex(l => l.type === "tower");
      // Find last DP point (target)
      const lastDpIndex = measurePointLabels.findLastIndex(l => l.type === "dp");

      if (firstTowerIndex !== -1 && lastDpIndex !== -1 && firstTowerIndex < lastDpIndex) {
        const sourcePoint = measurePoints[firstTowerIndex];
        const targetPoint = measurePoints[lastDpIndex];

        // Find matching tower/DP by coordinates
        const sourceTower = towers.find(t =>
          Math.abs(t.longitude - sourcePoint[0]) < 0.0001 && Math.abs(t.latitude - sourcePoint[1]) < 0.0001
        );
        const targetDp = dps.find(d =>
          Math.abs(d.longitude - targetPoint[0]) < 0.0001 && Math.abs(d.latitude - targetPoint[1]) < 0.0001
        );

        if (sourceTower && targetDp) {
          setSourceType("tower");
          setSourceId(sourceTower.id);
          setTargetType("dp");
          setTargetId(targetDp.id);
          setFranchise(targetDp.franchise);
          setIsAutoDetected(true);
        }
      }
    }
  }, [measurePoints, measurePointLabels, towers, dps, isAutoDetected]);

  const sourceOptions = sourceType === "tower"
    ? towers
    : dps.filter(d => d.franchise === franchise);
  const targetOptions = targetType === "tower"
    ? towers
    : dps.filter(d => d.franchise === franchise);
  const filteredCables = cables.filter(c => c.franchise === franchise);

  // Type assertions for TypeScript
  const typedSourceOptions = sourceType === "tower"
    ? sourceOptions as Tower[]
    : sourceOptions as DP[];
  const typedTargetOptions = targetType === "tower"
    ? targetOptions as Tower[]
    : targetOptions as DP[];

  useEffect(() => {
    if (!isAutoDetected) {
      if (sourceOptions.length > 0) setSourceId(sourceOptions[0].id);
      if (targetOptions.length > 0) setTargetId(targetOptions[0].id);
    }
    if (filteredCables.length > 0) {
      setCableId(filteredCables[0].id);
      setCoreNumber(1);
    }
    setFormError("");
  }, [franchise, sourceType, targetType, sourceOptions, targetOptions, filteredCables, typedSourceOptions, typedTargetOptions, isAutoDetected]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    // Validation with clear error messages
    if (sourceOptions.length === 0) {
      setFormError(`No ${sourceType === "tower" ? "towers" : "DPs"} available for ${franchise} franchise. Add a ${sourceType === "tower" ? "tower" : "DP"} first.`);
      return;
    }
    if (targetOptions.length === 0) {
      setFormError(`No ${targetType === "tower" ? "towers" : "DPs"} available for ${franchise} franchise. Add a ${targetType === "tower" ? "tower" : "DP"} first.`);
      return;
    }
    if (filteredCables.length === 0) {
      setFormError(`No cables available for ${franchise} franchise. Add a cable first.`);
      return;
    }
    if (!sourceId) {
      setFormError("Please select a source");
      return;
    }
    if (!targetId) {
      setFormError("Please select a target");
      return;
    }
    if (!cableId) {
      setFormError("Please select a cable");
      return;
    }
    if (sourceId === targetId) {
      setFormError("Source and target cannot be the same");
      return;
    }
    onSubmit({ sourceType, sourceId, targetType, targetId, cableId, coreNumber });
  };

  const getSourceLabel = (id: string) => {
    if (sourceType === "tower") {
      const t = towers.find(t => t.id === id);
      return t ? `Tower: ${t.name}` : id;
    }
    const d = dps.find(d => d.id === id);
    return d ? `DP: ${d.dp_number}` : id;
  };

  const getTargetLabel = (id: string) => {
    if (targetType === "tower") {
      const t = towers.find(t => t.id === id);
      return t ? `Tower: ${t.name}` : id;
    }
    const d = dps.find(d => d.id === id);
    return d ? `DP: ${d.dp_number}` : id;
  };

  return (
    <div className="flex-1 flex flex-col animate-slide-in-right">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-slate-800 flex-shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className={`px-2 py-1 rounded text-xs font-semibold shrink-0 ${
            franchise === "GTPL"
              ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
              : "bg-amber-500/20 text-amber-400 border border-amber-500/30"
          }`}>
            {franchise}
          </span>
          <h3 className="text-lg font-semibold text-white truncate">Save as Cable Route</h3>
        </div>
        <button onClick={onCancel} className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors shrink-0" aria-label="Close">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Franchise Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">Franchise *</label>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setFranchise("GTPL")}
              className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                franchise === "GTPL"
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              GTPL
            </button>
            <button
              type="button"
              onClick={() => setFranchise("RADINET")}
              className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                franchise === "RADINET"
                  ? "bg-amber-600 text-white"
                  : "bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              RADINET
            </button>
          </div>
        </div>

        {/* Source Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">Source *</label>
          <div className="flex gap-2 mb-2">
            <button
              type="button"
              onClick={() => !isAutoDetected && setSourceType("tower")}
              disabled={isAutoDetected}
              className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                sourceType === "tower"
                  ? "bg-blue-600 text-white"
                  : isAutoDetected
                  ? "bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed"
                  : "bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              Tower {isAutoDetected && sourceType === "tower" && <span className="ml-1 text-xs text-emerald-400">(auto)</span>}
            </button>
            <button
              type="button"
              onClick={() => !isAutoDetected && setSourceType("dp")}
              disabled={isAutoDetected}
              className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                sourceType === "dp"
                  ? "bg-blue-600 text-white"
                  : isAutoDetected
                  ? "bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed"
                  : "bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              DP {isAutoDetected && sourceType === "dp" && <span className="ml-1 text-xs text-emerald-400">(auto)</span>}
            </button>
          </div>
          <select
            value={sourceId}
            onChange={(e) => setSourceId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            required
          >
            {typedSourceOptions.map(opt => (
              <option key={opt.id} value={opt.id}>
                {sourceType === "tower"
                  ? `Tower: ${(opt as Tower).name}`
                  : `DP: ${(opt as DP).dp_number}`}
              </option>
            ))}
          </select>
          {sourceOptions.length === 0 && (
            <p className="text-xs text-red-400">No {sourceType === "tower" ? "towers" : "DPs"} available for {franchise}</p>
          )}
        </div>

        {/* Target Selection */}
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-400">Target *</label>
          <div className="flex gap-2 mb-2">
            <button
              type="button"
              onClick={() => !isAutoDetected && setTargetType("tower")}
              disabled={isAutoDetected}
              className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                targetType === "tower"
                  ? "bg-blue-600 text-white"
                  : isAutoDetected
                  ? "bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed"
                  : "bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              Tower {isAutoDetected && targetType === "tower" && <span className="ml-1 text-xs text-emerald-400">(auto)</span>}
            </button>
            <button
              type="button"
              onClick={() => !isAutoDetected && setTargetType("dp")}
              disabled={isAutoDetected}
              className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                targetType === "dp"
                  ? "bg-blue-600 text-white"
                  : isAutoDetected
                  ? "bg-slate-800 border border-slate-700 text-slate-500 cursor-not-allowed"
                  : "bg-slate-800 border border-slate-700 text-slate-300 hover:bg-slate-700 hover:text-white"
              }`}
            >
              DP {isAutoDetected && targetType === "dp" && <span className="ml-1 text-xs text-emerald-400">(auto)</span>}
            </button>
          </div>
          <select
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            className="w-full px-3 py-2 rounded-lg bg-slate-800 border border-slate-700 text-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            required
          >
            {typedTargetOptions.map(opt => (
              <option key={opt.id} value={opt.id}>
                {targetType === "tower"
                  ? `Tower: ${(opt as Tower).name}`
                  : `DP: ${(opt as DP).dp_number}`}
              </option>
            ))}
          </select>
          {targetOptions.length === 0 && (
            <p className="text-xs text-red-400">No {targetType === "tower" ? "towers" : "DPs"} available for {franchise}</p>
          )}
        </div>

        {/* Cable Selection */}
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
            <p className="text-xs text-red-400">No cables available for {franchise}</p>
          )}
        </div>

        {/* Core Number */}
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

        {/* Measurement Summary */}
        <div className="border-t border-slate-800 pt-4 bg-slate-800/30 rounded-lg p-3">
          <p className="text-xs font-medium text-slate-400 mb-2">Measurement Summary</p>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
              <p className="text-xs text-slate-500">Points</p>
              <p className="font-medium text-white">{measurePoints.length}</p>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
              <p className="text-xs text-slate-500">Segments</p>
              <p className="font-medium text-white">{measurePoints.length - 1}</p>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
              <p className="text-xs text-slate-500">Total Length</p>
              <p className="font-medium text-white text-violet-400">{totalLength.toLocaleString()} m</p>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3 border border-slate-700">
              <p className="text-xs text-slate-500">Route</p>
              <p className="font-medium text-white truncate">{getSourceLabel(sourceId)} → {getTargetLabel(targetId)}</p>
            </div>
          </div>
        </div>

        {/* Route Points Preview */}
        <div className="border-t border-slate-800 pt-4">
          <p className="text-xs font-medium text-slate-400 mb-2">Measured Points ({measurePoints.length})</p>
          <div className="bg-slate-800/50 rounded-lg p-3 max-h-40 overflow-y-auto font-mono text-xs text-slate-300">
            {measurePoints.map(([lng, lat], i) => (
              <div key={i} className="flex gap-2">
                <span className="text-slate-500">{i + 1}.</span>
                <span>[{lat.toFixed(6)}, {lng.toFixed(6)}]</span>
              </div>
            ))}
          </div>
        </div>

        {/* Form Validation Error */}
        {formError && (
          <div className="bg-red-500/20 border border-red-500/30 text-red-400 text-xs px-3 py-2 rounded-lg animate-slide-up">
            {formError}
          </div>
        )}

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
            disabled={isLoading}
            className="flex-1 rounded-lg bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-violet-500 disabled:opacity-50"
          >
            {isLoading ? "Saving..." : "Save Cable Route"}
          </button>
        </div>
      </form>
    </div>
  );
}
