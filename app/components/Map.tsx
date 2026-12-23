"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

interface MapProps {
  center: [number, number];
  zoom: number;
  onClick: (lat: number, lng: number) => void;
  onMoveEnd: (center: [number, number], zoom: number) => void;
  markers: Array<{
    id: string;
    position: [number, number];
    franchise: "GTPL" | "RADINET";
    dp_number: string;
    cable: string;
    input_core_no: number;
    power_dbm: number;
    cableMeters: number | null;
    outputs: Array<{ output_no: number; colour: string; power_dbm: number }>;
    onClick: (e: L.LeafletMouseEvent) => void;
  }>;
  selectedMarkerId: string | null;
  addingMarker: boolean;
  // Cable mapping props
  towers: Array<{
    id: string;
    position: [number, number];
    franchise: "GTPL" | "RADINET";
    name: string;
    latitude: number;
    longitude: number;
    description: string | null;
    created_at: string;
    towerNumber: number;
  }>;
  cableRoutes: Array<{
    id: string;
    franchise: "GTPL" | "RADINET";
    cableName: string;
    coordinates: [number, number][];
    lengthMeters: number;
    sourceType: "tower" | "dp";
    sourceId: string;
    targetId: string;
  }>;
  onCableRouteClick: (route: any) => void;
  onTowerClick: (tower: any, e: L.LeafletMouseEvent) => void;
  settingTower: boolean;
  role: "owner" | "engineer" | null;
  // Cable route drawing props
  drawingCableRoute?: boolean;
  cableRouteSource?: { type: "tower" | "dp"; id: string; position: [number, number]; franchise: "GTPL" | "RADINET" } | null;
  cableRoutePoints?: [number, number][];
  selectedRouteId?: string | null;
  // Cable route editing props
  editingRouteId?: string | null;
  editingRouteCoords?: [number, number][] | null;
  routeEditMode?: "edit" | "extend" | null;
  onRoutePointsChange?: (routeId: string, coordinates: [number, number][]) => void;
  onAddRoutePoint?: (routeId: string, index: number, latLng: [number, number]) => void;
  onRemoveRoutePoint?: (routeId: string, index: number) => void;
  // Measure tool props
  measuring?: boolean;
  measurePoints?: [number, number][];
  measurePointLabels?: Array<{ name: string; type: "tower" | "dp" | "road" }>;
  measureSegments?: number[];
  totalMeasureLength?: number;
  onFinishMeasure?: () => void;
  onCancelMeasure?: () => void;
}

const franchiseColors = {
  GTPL: "#10b981",
  RADINET: "#f59e0b",
};

const franchiseColorDark = {
  GTPL: "#059669",
  RADINET: "#d97706",
};

function distanceToSegment(point: L.LatLng, p1: L.LatLngExpression, p2: L.LatLngExpression): number {
  const x = point.lat;
  const y = point.lng;
  const x1 = (p1 as [number, number])[0];
  const y1 = (p1 as [number, number])[1];
  const x2 = (p2 as [number, number])[0];
  const y2 = (p2 as [number, number])[1];

  const A = x - x1;
  const B = y - y1;
  const C = x2 - x1;
  const D = y2 - y1;

  const dot = A * C + B * D;
  const lenSq = C * C + D * D;
  let param = -1;
  if (lenSq !== 0) param = dot / lenSq;

  let xx, yy;
  if (param < 0) { xx = x1; yy = y1; }
  else if (param > 1) { xx = x2; yy = y2; }
  else { xx = x1 + param * C; yy = y1 + param * D; }

  const dx = x - xx;
  const dy = y - yy;
  return Math.sqrt(dx * dx + dy * dy);
}

function createCustomIcon(franchise: "GTPL" | "RADINET", isSelected: boolean) {
  const color = franchiseColors[franchise];
  const colorDark = franchiseColorDark[franchise];
  const size = isSelected ? 28 : 22;
  const borderSize = isSelected ? 4 : 3;

  return L.divIcon({
    className: "custom-dp-marker",
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 50% 50% 50% 0;
        background: ${color};
        border: ${borderSize}px solid ${colorDark};
        transform: rotate(-45deg);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 8px rgba(0,0,0,0.4);
      ">
        <div style="
          transform: rotate(45deg);
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          height: 100%;
        ">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
            <circle cx="12" cy="10" r="3"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size],
  });
}

function createTowerIcon(franchise: "GTPL" | "RADINET", isSelected: boolean) {
  const color = franchiseColors[franchise];
  const colorDark = franchiseColorDark[franchise];
  const size = isSelected ? 32 : 26;

  return L.divIcon({
    className: "tower-marker",
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 50%;
        background: ${color};
        border: 3px solid ${colorDark};
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 10px rgba(0,0,0,0.5);
      ">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2L4 8v12h16V8L12 2z"/>
          <path d="M4 16h16"/>
          <path d="M8 12v8"/>
          <path d="M16 12v8"/>
        </svg>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function createLabelIcon(dpNumber: string, franchise: "GTPL" | "RADINET", isSelected: boolean) {
  const colorDark = franchiseColorDark[franchise];
  const digits = dpNumber.replace(/\D/g, "");
  const labelText = digits ? `DP ${digits}` : dpNumber;
  const labelWidth = Math.round(labelText.length * 7.5 + 18);
  const labelHeight = 24;

  return L.divIcon({
    className: "dp-label-marker",
    html: `
      <div style="
        white-space: nowrap;
        background: rgba(20, 38, 26, 0.96);
        color: white;
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 700;
        font-family: monospace;
        border: 2px solid ${colorDark};
        box-shadow: 0 2px 10px rgba(0,0,0,0.4);
        pointer-events: none;
        width: ${labelWidth}px;
        text-align: center;
      ">
        ${labelText}
      </div>
    `,
    iconSize: [labelWidth, labelHeight],
    iconAnchor: [labelWidth / 2, -16],
    popupAnchor: [0, 0],
  });
}

function createDistanceLabel(text: string, franchise: "GTPL" | "RADINET") {
  const colorDark = franchiseColorDark[franchise];

  return L.divIcon({
    className: "distance-label",
    html: `
      <div style="
        background: rgba(20, 38, 26, 0.95);
        color: white;
        padding: 2px 6px;
        border-radius: 3px;
        font-size: 10px;
        font-weight: 600;
        font-family: monospace;
        border: 1px solid ${colorDark};
        box-shadow: 0 1px 4px rgba(0,0,0,0.4);
        pointer-events: none;
        white-space: nowrap;
        text-align: center;
      ">
        ${text}
      </div>
    `,
    iconSize: [64, 22],
    iconAnchor: [32, 26],
    popupAnchor: [0, 0],
  });
}

function createTowerLabelIcon(towerNumber: number, franchise: "GTPL" | "RADINET", isSelected: boolean) {
  const colorDark = franchiseColorDark[franchise];
  const labelText = `Tower ${towerNumber}`;
  const labelWidth = Math.round(labelText.length * 7.5 + 18);
  const labelHeight = 24;

  return L.divIcon({
    className: "tower-label-marker",
    html: `
      <div style="
        white-space: nowrap;
        background: rgba(20, 38, 26, 0.96);
        color: white;
        padding: 3px 8px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 700;
        font-family: monospace;
        border: 2px solid ${colorDark};
        box-shadow: 0 2px 10px rgba(0,0,0,0.4);
        pointer-events: none;
        width: ${labelWidth}px;
        text-align: center;
      ">
        ${labelText}
      </div>
    `,
    iconSize: [labelWidth, labelHeight],
    iconAnchor: [labelWidth / 2, -18],
    popupAnchor: [0, 0],
  });
}

export function Map({
  center,
  zoom,
  onClick,
  onMoveEnd,
  markers,
  selectedMarkerId,
  addingMarker,
  towers,
  cableRoutes,
  onCableRouteClick,
  onTowerClick,
  settingTower,
  role,
  drawingCableRoute,
  cableRouteSource,
  cableRoutePoints,
  selectedRouteId,
  editingRouteId,
  editingRouteCoords,
  routeEditMode,
  onRoutePointsChange,
  onAddRoutePoint,
  onRemoveRoutePoint,
  measuring,
  measurePoints,
  measurePointLabels,
  measureSegments,
  totalMeasureLength,
  onFinishMeasure,
  onCancelMeasure,
}: MapProps) {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pinMarkersRef = useRef<Record<string, L.Marker>>({});
  const labelMarkersRef = useRef<Record<string, L.Marker>>({});
  const towerMarkersRef = useRef<Record<string, L.Marker>>({});
  const towerLabelMarkersRef = useRef<Record<string, L.Marker>>({});
  const cablePolylinesRef = useRef<Record<string, L.Polyline>>({});
  const cableHitPolylinesRef = useRef<Record<string, L.Polyline>>({});
  const editingPreviewPolylineRef = useRef<L.Polyline | null>(null);
  const editingPreviewHitPolylineRef = useRef<L.Polyline | null>(null);
  const distanceLabelsRef = useRef<Record<string, L.Marker>>({});
  const drawingPolylineRef = useRef<L.Polyline | null>(null);
  const routePointMarkersRef = useRef<Record<string, L.Marker[]>>({});
  const clickHandlerRef = useRef<(e: L.LeafletMouseEvent) => void>(() => {});
  // Measure tool refs
  const measurePolylineRef = useRef<L.Polyline | null>(null);
  const measurePointMarkersRef = useRef<L.Marker[]>([]);
  const measureSegmentLabelsRef = useRef<L.Marker[]>([]);
  const measureTotalLabelRef = useRef<L.Marker | null>(null);
  const onClickRef = useRef(onClick);
  const onMoveEndRef = useRef(onMoveEnd);
  const addingMarkerRef = useRef(addingMarker);
  const settingTowerRef = useRef(settingTower);
  const measuringRef = useRef(measuring);
  const roleRef = useRef(role);
  const selectedRouteIdRef = useRef(selectedRouteId);
  const editingRouteIdRef = useRef(editingRouteId);
  const editingRouteCoordsRef = useRef<[number, number][] | null | undefined>(undefined);
  const drawingCableRouteRef = useRef(drawingCableRoute);
  const routeEditModeRef = useRef(routeEditMode);
  const onCableRouteClickRef = useRef(onCableRouteClick);
  const onRoutePointsChangeRef = useRef(onRoutePointsChange);
  const onAddRoutePointRef = useRef(onAddRoutePoint);
  const onRemoveRoutePointRef = useRef(onRemoveRoutePoint);
  const [hoveredMarkerId, setHoveredMarkerId] = useState<string | null>(null);
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);
  const [mapReady, setMapReady] = useState(false);

  // Keep refs updated with latest props
  useEffect(() => { onClickRef.current = onClick; }, [onClick]);
  useEffect(() => { onMoveEndRef.current = onMoveEnd; }, [onMoveEnd]);
  useEffect(() => { addingMarkerRef.current = addingMarker; }, [addingMarker]);
  useEffect(() => { settingTowerRef.current = settingTower; }, [settingTower]);
  useEffect(() => { measuringRef.current = measuring; }, [measuring]);
  useEffect(() => { roleRef.current = role; }, [role]);
  useEffect(() => { selectedRouteIdRef.current = selectedRouteId; }, [selectedRouteId]);
  useEffect(() => { editingRouteIdRef.current = editingRouteId; }, [editingRouteId]);
  // Panel khula ho ya Edit/Extend chal raha ho to chhota Cable Route hover box band rakho.
  useEffect(() => {
    if (selectedRouteId || editingRouteId) setHoveredRouteId(null);
  }, [selectedRouteId, editingRouteId]);
  useEffect(() => { editingRouteCoordsRef.current = editingRouteCoords; }, [editingRouteCoords]);
  useEffect(() => { drawingCableRouteRef.current = drawingCableRoute; }, [drawingCableRoute]);
  useEffect(() => { routeEditModeRef.current = routeEditMode; }, [routeEditMode]);
  useEffect(() => { onCableRouteClickRef.current = onCableRouteClick; }, [onCableRouteClick]);
  useEffect(() => { onRoutePointsChangeRef.current = onRoutePointsChange; }, [onRoutePointsChange]);
  useEffect(() => { onAddRoutePointRef.current = onAddRoutePoint; }, [onAddRoutePoint]);
  useEffect(() => { onRemoveRoutePointRef.current = onRemoveRoutePoint; }, [onRemoveRoutePoint]);

  // Update drawing polyline preview
  useEffect(() => {
    if (!mapRef.current) return;

    // Remove existing drawing polyline
    if (drawingPolylineRef.current) {
      mapRef.current.removeLayer(drawingPolylineRef.current);
      drawingPolylineRef.current = null;
    }

    // Add new drawing polyline if in drawing mode with points
    if (drawingCableRoute && cableRoutePoints && cableRoutePoints.length >= 2) {
      const color = cableRouteSource?.franchise === "GTPL" ? "#10b981" : "#f59e0b";
      const latLngs = cableRoutePoints.map(([lng, lat]) => [lat, lng] as L.LatLngExpression);

      drawingPolylineRef.current = L.polyline(latLngs, {
        color,
        weight: 3,
        opacity: 0.8,
        dashArray: "8, 4",
        dashOffset: "0",
      }).addTo(mapRef.current);
    }
  }, [drawingCableRoute, cableRoutePoints, cableRouteSource]);

  // Initialize map
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    mapRef.current = map;
    setMapReady(true);

    // Test-only: expose map on window for Playwright tests (dev mode)
    if (process.env.NODE_ENV === 'development') {
      (window as any).__TEST_LEAFLET_MAP__ = map;
    }

    clickHandlerRef.current = (e: L.LeafletMouseEvent) => {
      if (roleRef.current !== "owner") return;
      if (
        measuringRef.current ||
        settingTowerRef.current ||
        addingMarkerRef.current ||
        drawingCableRouteRef.current ||
        editingRouteIdRef.current
      ) {
        onClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    };
    map.on("click", clickHandlerRef.current);

    map.on("contextmenu", (e: L.LeafletMouseEvent) => {
      if (addingMarkerRef.current || settingTowerRef.current) {
        e.originalEvent.preventDefault();
      }
    });

    map.on("moveend", () => {
      const newCenter = map.getCenter();
      const newZoom = map.getZoom();
      onMoveEndRef.current([newCenter.lat, newCenter.lng], newZoom);
    });

    return () => {
      map.off("click", clickHandlerRef.current);
      map.off("contextmenu");
      map.off("moveend");
      if (drawingPolylineRef.current) {
        map.removeLayer(drawingPolylineRef.current);
        drawingPolylineRef.current = null;
      }
      if (measurePolylineRef.current) {
        map.removeLayer(measurePolylineRef.current);
        measurePolylineRef.current = null;
      }
      measurePointMarkersRef.current.forEach(m => map.removeLayer(m));
      measureSegmentLabelsRef.current.forEach(m => map.removeLayer(m));
      if (measureTotalLabelRef.current) {
        map.removeLayer(measureTotalLabelRef.current);
        measureTotalLabelRef.current = null;
      }
      Object.values(routePointMarkersRef.current).forEach(markers => markers.forEach(m => map.removeLayer(m)));
      Object.values(pinMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(labelMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(towerMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(towerLabelMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(cablePolylinesRef.current).forEach(p => map.removeLayer(p));
      Object.values(cableHitPolylinesRef.current).forEach(p => map.removeLayer(p));
      if (editingPreviewPolylineRef.current) {
        map.removeLayer(editingPreviewPolylineRef.current);
        editingPreviewPolylineRef.current = null;
      }
      Object.values(distanceLabelsRef.current).forEach(m => map.removeLayer(m));
      pinMarkersRef.current = {};
      labelMarkersRef.current = {};
      towerMarkersRef.current = {};
      towerLabelMarkersRef.current = {};
      cablePolylinesRef.current = {};
      cableHitPolylinesRef.current = {};
      distanceLabelsRef.current = {};
      routePointMarkersRef.current = {};
      measurePointMarkersRef.current = [];
      measureSegmentLabelsRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update DP markers
  useEffect(() => {
    if (!mapRef.current) return;

    const currentIds = new Set(markers.map((m) => m.id));
    const existingPinIds = Object.keys(pinMarkersRef.current);
    const existingLabelIds = Object.keys(labelMarkersRef.current);

    for (const id of existingPinIds) {
      if (!currentIds.has(id)) {
        const marker = pinMarkersRef.current[id];
        if (marker) {
          mapRef.current?.removeLayer(marker);
          delete pinMarkersRef.current[id];
        }
      }
    }

    for (const id of existingLabelIds) {
      if (!currentIds.has(id)) {
        const marker = labelMarkersRef.current[id];
        if (marker) {
          mapRef.current?.removeLayer(marker);
          delete labelMarkersRef.current[id];
        }
      }
    }

    for (const markerData of markers) {
      const isSelected = markerData.id === selectedMarkerId;

      let pinMarker = pinMarkersRef.current[markerData.id];
      const pinIcon = createCustomIcon(markerData.franchise, isSelected);

      if (pinMarker) {
        pinMarker.setLatLng(markerData.position as L.LatLngExpression);
        const pinKey = `pin-${markerData.franchise}-${isSelected}`;
        if ((pinMarker as unknown as { __iconKey?: string }).__iconKey !== pinKey) {
          pinMarker.setIcon(pinIcon);
          (pinMarker as unknown as { __iconKey?: string }).__iconKey = pinKey;
        }
      } else {
        pinMarker = L.marker(markerData.position as L.LatLngExpression, { icon: pinIcon })
          .addTo(mapRef.current!)
          .on("click", (e: L.LeafletMouseEvent) => {
            L.DomEvent.stopPropagation(e.originalEvent);
            markerData.onClick(e);
          })
          .on("mouseover", () => setHoveredMarkerId(markerData.id))
          .on("mouseout", () => setHoveredMarkerId(null));
        pinMarkersRef.current[markerData.id] = pinMarker;
      }

      let labelMarker = labelMarkersRef.current[markerData.id];
      const labelIcon = createLabelIcon(markerData.dp_number, markerData.franchise, isSelected);

      if (labelMarker) {
        labelMarker.setLatLng(markerData.position as L.LatLngExpression);
        const labelKey = `label-${markerData.dp_number}-${markerData.franchise}-${isSelected}`;
        if ((labelMarker as unknown as { __iconKey?: string }).__iconKey !== labelKey) {
          labelMarker.setIcon(labelIcon);
          (labelMarker as unknown as { __iconKey?: string }).__iconKey = labelKey;
        }
      } else {
        labelMarker = L.marker(markerData.position as L.LatLngExpression, {
          icon: labelIcon,
          interactive: true,
          keyboard: false,
        }).addTo(mapRef.current!);
        labelMarkersRef.current[markerData.id] = labelMarker;
      }
      // Mobile par DP label tap karne se bhi wahi jaankari khule jo pin tap karne se khulti hai.
      labelMarker.off("click");
      labelMarker.on("click", (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e.originalEvent);
        markerData.onClick(e);
      });
    }
  }, [markers, selectedMarkerId]);

  // Update tower markers
  useEffect(() => {
    if (!mapRef.current) return;

    const currentIds = new Set(towers.map((t) => t.id));
    const existingMarkerIds = Object.keys(towerMarkersRef.current);
    const existingLabelIds = Object.keys(towerLabelMarkersRef.current);

    for (const id of existingMarkerIds) {
      if (!currentIds.has(id)) {
        const marker = towerMarkersRef.current[id];
        if (marker) {
          mapRef.current?.removeLayer(marker);
          delete towerMarkersRef.current[id];
        }
      }
    }

    for (const id of existingLabelIds) {
      if (!currentIds.has(id)) {
        const marker = towerLabelMarkersRef.current[id];
        if (marker) {
          mapRef.current?.removeLayer(marker);
          delete towerLabelMarkersRef.current[id];
        }
      }
    }

    for (const tower of towers) {
      const isSelected = false;
      let marker = towerMarkersRef.current[tower.id];
      const icon = createTowerIcon(tower.franchise, isSelected);

      if (marker) {
        marker.setLatLng(tower.position as L.LatLngExpression);
        const towerKey = `tower-${tower.franchise}-${isSelected}`;
        if ((marker as unknown as { __iconKey?: string }).__iconKey !== towerKey) {
          marker.setIcon(icon);
          (marker as unknown as { __iconKey?: string }).__iconKey = towerKey;
        }
      } else {
        marker = L.marker(tower.position as L.LatLngExpression, { icon })
          .addTo(mapRef.current!)
          .on("click", (e: L.LeafletMouseEvent) => {
            L.DomEvent.stopPropagation(e.originalEvent);
            onTowerClick(tower, e);
          })
          .on("mouseover", () => setHoveredMarkerId(`tower-${tower.id}`))
          .on("mouseout", () => setHoveredMarkerId(null));
        towerMarkersRef.current[tower.id] = marker;
      }

      // Tower label
      let labelMarker = towerLabelMarkersRef.current[tower.id];
      const labelIcon = createTowerLabelIcon(tower.towerNumber, tower.franchise, isSelected);

      if (labelMarker) {
        labelMarker.setLatLng(tower.position as L.LatLngExpression);
        const towerLabelKey = `towerlabel-${tower.towerNumber}-${tower.franchise}-${isSelected}`;
        if ((labelMarker as unknown as { __iconKey?: string }).__iconKey !== towerLabelKey) {
          labelMarker.setIcon(labelIcon);
          (labelMarker as unknown as { __iconKey?: string }).__iconKey = towerLabelKey;
        }
      } else {
        labelMarker = L.marker(tower.position as L.LatLngExpression, {
          icon: labelIcon,
          interactive: true,
          keyboard: false,
        }).addTo(mapRef.current!);
        towerLabelMarkersRef.current[tower.id] = labelMarker;
      }
      // Mobile par Tower label tap karne se bhi Tower jaankari khule.
      labelMarker.off("click");
      labelMarker.on("click", (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e.originalEvent);
        onTowerClick(tower, e);
      });
    }
  }, [towers]);

  // Update cable routes
  useEffect(() => {
    if (!mapRef.current) return;

    const currentIds = new Set(cableRoutes.map((r) => r.id));
    const existingIds = new Set([
      ...Object.keys(cablePolylinesRef.current),
      ...Object.keys(cableHitPolylinesRef.current),
      ...Object.keys(distanceLabelsRef.current),
    ]);

    for (const id of existingIds) {
      if (!currentIds.has(id)) {
        const polyline = cablePolylinesRef.current[id];
        if (polyline) {
          mapRef.current?.removeLayer(polyline);
          delete cablePolylinesRef.current[id];
        }
        const hitPolyline = cableHitPolylinesRef.current[id];
        if (hitPolyline) {
          mapRef.current?.removeLayer(hitPolyline);
          delete cableHitPolylinesRef.current[id];
        }
        const label = distanceLabelsRef.current[id];
        if (label) {
          mapRef.current?.removeLayer(label);
          delete distanceLabelsRef.current[id];
        }
      }
    }

    for (const route of cableRoutes) {
      const color = franchiseColors[route.franchise];
      const latLngs = route.coordinates.map(([lng, lat]) => [lat, lng] as L.LatLngExpression);
      const handleRouteClick = (e: L.LeafletMouseEvent) => {
        if (
          editingRouteIdRef.current ||
          measuringRef.current ||
          drawingCableRouteRef.current ||
          settingTowerRef.current ||
          addingMarkerRef.current
        ) {
          return;
        }
        L.DomEvent.stopPropagation(e.originalEvent);
        setHoveredRouteId(null);
        onCableRouteClickRef.current({ id: route.id });
      };
      const handleRouteMouseOver = () => {
        if (
          selectedRouteIdRef.current ||
          editingRouteIdRef.current ||
          measuringRef.current ||
          drawingCableRouteRef.current ||
          settingTowerRef.current ||
          addingMarkerRef.current
        ) {
          setHoveredRouteId(null);
          return;
        }
        setHoveredRouteId(route.id);
      };
      const handleRouteMouseOut = () => setHoveredRouteId(null);

      let polyline = cablePolylinesRef.current[route.id];
      if (polyline) {
        polyline.setLatLngs(latLngs);
        polyline.setStyle({ color, weight: 3, opacity: 0.9 });
        polyline.off("click");
        polyline.off("mouseover");
        polyline.off("mouseout");
        polyline.on("click", handleRouteClick);
        polyline.on("mouseover", handleRouteMouseOver);
        polyline.on("mouseout", handleRouteMouseOut);
      } else {
        polyline = L.polyline(latLngs, {
          color,
          weight: 3,
          opacity: 0.9,
          smoothFactor: 1,
        })
          .addTo(mapRef.current!)
          .on("click", handleRouteClick)
          .on("mouseover", handleRouteMouseOver)
          .on("mouseout", handleRouteMouseOut);
        cablePolylinesRef.current[route.id] = polyline;
      }

      // Wide invisible tap target so the thin saved line is easy to tap on mobile.
      let hitPolyline = cableHitPolylinesRef.current[route.id];
      if (hitPolyline) {
        hitPolyline.setLatLngs(latLngs);
        hitPolyline.off("click");
        hitPolyline.off("mouseover");
        hitPolyline.off("mouseout");
        hitPolyline.on("click", handleRouteClick);
        hitPolyline.on("mouseover", handleRouteMouseOver);
        hitPolyline.on("mouseout", handleRouteMouseOut);
      } else {
        hitPolyline = L.polyline(latLngs, {
          color,
          weight: 22,
          opacity: 0.01,
          smoothFactor: 1,
        })
          .addTo(mapRef.current!)
          .on("click", handleRouteClick)
          .on("mouseover", handleRouteMouseOver)
          .on("mouseout", handleRouteMouseOut);
        cableHitPolylinesRef.current[route.id] = hitPolyline;
      }
      const routeLayersInteractive = !editingRouteId;
      [polyline, hitPolyline].forEach((layer) => {
        layer.options.interactive = routeLayersInteractive;
        const path = (layer as unknown as { _path?: SVGElement })._path;
        if (path) path.style.pointerEvents = routeLayersInteractive ? "" : "none";
      });
      hitPolyline.bringToFront();
      polyline.bringToFront();

      // Distance label at midpoint (existing duplicate-label behaviour is unchanged).
      let label = distanceLabelsRef.current[route.id];
      if (latLngs.length >= 2) {
        const midIndex = Math.floor(latLngs.length / 2);
        const midPoint = latLngs[midIndex];
        const distanceText = `${route.lengthMeters}m`;

        if (label) {
          label.setLatLng(midPoint);
          label.setIcon(createDistanceLabel(distanceText, route.franchise));
        } else {
          label = L.marker(midPoint, { zIndexOffset: 1000,
            icon: createDistanceLabel(distanceText, route.franchise),
            interactive: false,
          }).addTo(mapRef.current!);
          distanceLabelsRef.current[route.id] = label;
        }
      } else if (label) {
        mapRef.current?.removeLayer(label);
        delete distanceLabelsRef.current[route.id];
      }
    }
  }, [cableRoutes, mapReady, editingRouteId]);

  // Route preview + draggable point markers for Owner edit/extend
  useEffect(() => {
    if (!mapRef.current) return;

    const clearEditingLayers = () => {
      if (editingPreviewPolylineRef.current) {
        mapRef.current?.removeLayer(editingPreviewPolylineRef.current);
        editingPreviewPolylineRef.current = null;
      }
      if (editingPreviewHitPolylineRef.current) {
        mapRef.current?.removeLayer(editingPreviewHitPolylineRef.current);
        editingPreviewHitPolylineRef.current = null;
      }
      Object.values(routePointMarkersRef.current).forEach((markers) =>
        markers.forEach((marker) => mapRef.current?.removeLayer(marker))
      );
      routePointMarkersRef.current = {};
    };

    clearEditingLayers();

    if (!editingRouteId || !editingRouteCoords || role !== "owner") {
      return clearEditingLayers;
    }

    const route = cableRoutes.find((item) => item.id === editingRouteId);
    if (!route) return clearEditingLayers;

    const color = franchiseColors[route.franchise];
    const latLngs = editingRouteCoords.map(([lng, lat]) => [lat, lng] as L.LatLngExpression);

    const preview = L.polyline(latLngs, {
      color,
      weight: 5,
      opacity: 0.95,
      dashArray: "8, 5",
      lineCap: "round",
      lineJoin: "round",
    }).addTo(mapRef.current);
    editingPreviewPolylineRef.current = preview;
    preview.bringToFront();

    if (routeEditMode === "edit") {
      const handlePreviewClick = (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e.originalEvent);
        let minDist = Infinity;
        let insertIndex = 1;
        for (let i = 0; i < latLngs.length - 1; i++) {
          const dist = distanceToSegment(e.latlng, latLngs[i], latLngs[i + 1]);
          if (dist < minDist) {
            minDist = dist;
            insertIndex = i + 1;
          }
        }
        onAddRoutePointRef.current?.(editingRouteId, insertIndex, [e.latlng.lng, e.latlng.lat]);
      };
      preview.on("click", handlePreviewClick);
      const previewHit = L.polyline(latLngs, {
        color,
        weight: 24,
        opacity: 0.01,
        lineCap: "round",
        lineJoin: "round",
      }).addTo(mapRef.current);
      previewHit.on("click", handlePreviewClick);
      editingPreviewHitPolylineRef.current = previewHit;
      previewHit.bringToFront();
      preview.bringToFront();
    }

    const markers: L.Marker[] = [];
    latLngs.forEach((latLng, index) => {
      const isFirst = index === 0;
      const isLast = index === latLngs.length - 1;
      const size = isFirst || isLast ? 20 : 16;

      const marker = L.marker(latLng, {
        draggable: true,
        icon: L.divIcon({
          className: "route-point-marker",
          html: `
            <div style="
              width: ${size}px;
              height: ${size}px;
              border-radius: 50%;
              background: ${color};
              border: 3px solid white;
              box-shadow: 0 2px 8px rgba(0,0,0,0.55);
              cursor: move;
              box-sizing: border-box;
            "></div>
          `,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        }),
        zIndexOffset: 1200,
      })
        .addTo(mapRef.current!)
        .on("drag", (e) => {
          const dragged = e.target.getLatLng();
          const previewLatLngs = editingRouteCoords.map(([lng, lat], pointIndex) =>
            pointIndex === index
              ? ([dragged.lat, dragged.lng] as L.LatLngExpression)
              : ([lat, lng] as L.LatLngExpression)
          );
          preview.setLatLngs(previewLatLngs);
        })
        .on("dragend", (e) => {
          const newLatLng = e.target.getLatLng();
          const updatedCoords = editingRouteCoords.map((coord, pointIndex) =>
            pointIndex === index ? ([newLatLng.lng, newLatLng.lat] as [number, number]) : coord
          );
          onRoutePointsChangeRef.current?.(editingRouteId, updatedCoords);
        })
        .on("contextmenu", (e) => {
          e.originalEvent.preventDefault();
          L.DomEvent.stopPropagation(e.originalEvent);
          if (routeEditModeRef.current === "edit" && latLngs.length > 2 && !isFirst && !isLast) {
            onRemoveRoutePointRef.current?.(editingRouteId, index);
          }
        });

      markers.push(marker);
    });

    routePointMarkersRef.current[editingRouteId] = markers;
    markers.forEach((marker) => marker.setZIndexOffset(1200));

    return clearEditingLayers;
  }, [editingRouteId, editingRouteCoords, cableRoutes, role, routeEditMode, mapReady]);

  // Measure tool rendering
  useEffect(() => {
    if (!mapRef.current) return;

    // Clear existing measure layers
    if (measurePolylineRef.current) {
      mapRef.current.removeLayer(measurePolylineRef.current);
      measurePolylineRef.current = null;
    }
    measurePointMarkersRef.current.forEach(m => mapRef.current?.removeLayer(m));
    measurePointMarkersRef.current = [];
    measureSegmentLabelsRef.current.forEach(m => mapRef.current?.removeLayer(m));
    measureSegmentLabelsRef.current = [];
    if (measureTotalLabelRef.current) {
      mapRef.current.removeLayer(measureTotalLabelRef.current);
      measureTotalLabelRef.current = null;
    }

    // Only render if measuring and has points
    if (measuring && measurePoints && measurePoints.length > 0) {
      const latLngs = measurePoints.map(([lng, lat]) => [lat, lng] as L.LatLngExpression);

      // Draw measure polyline
      measurePolylineRef.current = L.polyline(latLngs, {
        color: "#a855f7", // violet
        weight: 1.5,
        opacity: 0.95,
        dashArray: "4, 3",
        lineCap: "round",
        lineJoin: "round",
      }).addTo(mapRef.current);

      // Add point markers with numbers and labels
      measurePoints.forEach(([lng, lat], index) => {
        const isFirst = index === 0;
        const isLast = index === measurePoints.length - 1;
        const pointNumber = index + 1;
        const pointLabel = measurePointLabels?.[index];
        const markerSize = isFirst || isLast ? 16 : 12;
        const markerBorder = 2;

        const marker = L.marker([lat, lng], {
          icon: L.divIcon({
            className: "measure-point-marker",
            html: `
              <div style="
                width: ${markerSize}px;
                height: ${markerSize}px;
                border-radius: 50%;
                background: ${isFirst ? "#22c55e" : isLast ? "#ef4444" : "#a855f7"};
                border: ${markerBorder}px solid white;
                box-shadow: 0 2px 6px rgba(0,0,0,0.5);
                ${isFirst ? "animation: pulse 2s infinite;" : ""}
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: ${isFirst || isLast ? '9px' : '8px'};
                font-weight: 700;
                color: white;
                font-family: monospace;
                line-height: 1;
              ">
                ${pointNumber}
              </div>
              <style>
                @keyframes pulse {
                  0% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.7); }
                  70% { box-shadow: 0 0 0 8px rgba(34, 197, 94, 0); }
                  100% { box-shadow: 0 0 0 0 rgba(34, 197, 94, 0); }
                }
              </style>
            `,
            iconSize: [markerSize, markerSize],
            iconAnchor: [markerSize / 2, markerSize / 2],
          }),
          zIndexOffset: 1000,
          interactive: false,
        }).addTo(mapRef.current!);

        measurePointMarkersRef.current.push(marker);

        // Add label next to the point marker
        if (pointLabel && pointLabel.type === "tower") {
          const typeColors = { tower: "#10b981", dp: "#f59e0b", road: "#a855f7" };
          const typeIcons = { tower: "🗼", dp: "📍", road: "🛣️" };
          const labelColor = typeColors[pointLabel.type] || "#a855f7";
          const typeIcon = typeIcons[pointLabel.type] || "🛣️";

          const labelText = pointLabel.name;
          const labelWidth = Math.min(320, Math.max(150, labelText.length * 7 + 44));
          const mapWidth = mapRef.current!.getSize().x;
          const pointX = mapRef.current!.latLngToContainerPoint([lat, lng]).x;
          const clampedCenterX = Math.max(labelWidth / 2 + 4, Math.min(pointX, mapWidth - labelWidth / 2 - 4));
          const labelAnchorX = labelWidth / 2 + (pointX - clampedCenterX);
          const labelMarker = L.marker([lat, lng], {
            icon: L.divIcon({
              className: "measure-point-label",
              html: `
                <style>.measure-point-label,.measure-total-label,.measure-segment-label{background:transparent!important;border:none!important;overflow:visible!important;text-align:center}</style>
                <div style="
                  background: rgba(15, 23, 42, 0.95);
                  color: white;
                  padding: 4px 8px;
                  border-radius: 4px;
                  font-size: 11px;
                  font-weight: 500;
                  font-family: monospace;
                  box-shadow: 0 2px 8px rgba(0,0,0,0.5);
                  pointer-events: none;
                  white-space: nowrap;
                  display: inline-block;
                  border: 2px solid ${labelColor};
                ">
                  <span style="color: ${labelColor}; margin-right: 4px;">${typeIcon}</span>
                  ${labelText}
                </div>
              `,
              iconSize: [labelWidth, 30],
              iconAnchor: [labelAnchorX, 30],
            }),
            interactive: false,
          }).addTo(mapRef.current!);

          measurePointMarkersRef.current.push(labelMarker);
        }
      });

      // Add segment length labels
      if (measureSegments && measureSegments.length > 0) {
        measureSegments.forEach((segmentLength, index) => {
          if (index < latLngs.length - 1) {
            const p1 = latLngs[index] as [number, number];
            const p2 = latLngs[index + 1] as [number, number];
            const midLat = (p1[0] + p2[0]) / 2;
            const midLng = (p1[1] + p2[1]) / 2;

            const labelText = `${Math.round(segmentLength)} m`;
            // Estimate label width: ~7px per char + padding
            const estimatedWidth = labelText.length * 7 + 16;

            const label = L.marker([midLat, midLng], {
              icon: L.divIcon({
                className: "measure-segment-label",
                html: `
                  <div style="
                    background: rgba(15, 23, 42, 0.98);
                    color: #fafafa;
                    padding: 3px 8px;
                    border-radius: 4px;
                    font-size: 11px;
                    font-weight: 700;
                    font-family: 'JetBrains Mono', 'Fira Code', 'Monaco', monospace;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.6), 0 0 0 1px rgba(168, 85, 247, 0.3);
                    pointer-events: none;
                    white-space: nowrap;
                    transform: translateX(-50%) translateY(-100%);
                    border: 2px solid #a855f7;
                    text-shadow: 0 1px 2px rgba(0,0,0,0.8);
                  ">
                    ${labelText}
                  </div>
                `,
                iconSize: [estimatedWidth, 24],
                iconAnchor: [estimatedWidth / 2, 24],
              }),
              interactive: false,
              zIndexOffset: 1000,
            }).addTo(mapRef.current!);

            measureSegmentLabelsRef.current.push(label);
          }
        });
      }

      // Add total length label at the last point
      if (measurePoints.length >= 2 && totalMeasureLength !== undefined) {
        const lastPoint = latLngs[latLngs.length - 1];
        const totalWidth = 170;
        const totalMapWidth = mapRef.current.getSize().x;
        const totalPointX = mapRef.current.latLngToContainerPoint(lastPoint as L.LatLngExpression).x;
        const totalClampedCenterX = Math.max(totalWidth / 2 + 4, Math.min(totalPointX, totalMapWidth - totalWidth / 2 - 4));
        const totalAnchorX = totalWidth / 2 + (totalPointX - totalClampedCenterX);
        measureTotalLabelRef.current = L.marker(lastPoint, {
          icon: L.divIcon({
            className: "measure-total-label",
            html: `
              <div style="
                background: linear-gradient(135deg, #a855f7, #7c3aed);
                color: white;
                padding: 6px 10px;
                border-radius: 6px;
                font-size: 12px;
                font-weight: 700;
                font-family: monospace;
                box-shadow: 0 4px 12px rgba(168, 85, 247, 0.5);
                pointer-events: none;
                white-space: nowrap;
                display: inline-block; text-align: center;
                border: 2px solid white;
              ">
                Total: ${totalMeasureLength.toLocaleString()} m
              </div>
            `,
            iconSize: [totalWidth, 36],
            iconAnchor: [totalAnchorX, 36],
          }),
          interactive: false,
          zIndexOffset: 1100,
        }).addTo(mapRef.current!);
      }
    }

    return () => {
      if (measurePolylineRef.current) {
        mapRef.current?.removeLayer(measurePolylineRef.current);
        measurePolylineRef.current = null;
      }
      measurePointMarkersRef.current.forEach(m => mapRef.current?.removeLayer(m));
      measurePointMarkersRef.current = [];
      measureSegmentLabelsRef.current.forEach(m => mapRef.current?.removeLayer(m));
      measureSegmentLabelsRef.current = [];
      if (measureTotalLabelRef.current) {
        mapRef.current?.removeLayer(measureTotalLabelRef.current);
        measureTotalLabelRef.current = null;
      }
    };
  }, [measuring, measurePoints, measureSegments, totalMeasureLength]);

  // Update map center/zoom if changed externally
  useEffect(() => {
    if (mapRef.current) {
      const currentCenter = mapRef.current.getCenter();
      const currentZoom = mapRef.current.getZoom();
      if (
        Math.abs(currentCenter.lat - center[0]) > 0.0001 ||
        Math.abs(currentCenter.lng - center[1]) > 0.0001 ||
        currentZoom !== zoom
      ) {
        mapRef.current.setView(center, zoom, { animate: true });
      }
    }
  }, [center, zoom]);

  const hoveredMarker = markers.find((m) => m.id === hoveredMarkerId);
  const hoveredTower = towers.find((t) => `tower-${t.id}` === hoveredMarkerId);
  const hoveredRoute =
    selectedRouteId || editingRouteId
      ? undefined
      : cableRoutes.find((r) => r.id === hoveredRouteId);

  const tooltipPositionRef = useRef<{ x: number; y: number } | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (mapRef.current) {
      let point: L.Point | null = null;
      if (hoveredMarker) {
        point = mapRef.current.latLngToContainerPoint(hoveredMarker.position as L.LatLngExpression);
      } else if (hoveredTower) {
        point = mapRef.current.latLngToContainerPoint(hoveredTower.position as L.LatLngExpression);
      } else if (hoveredRoute && hoveredRoute.coordinates.length > 0) {
        const midIndex = Math.floor(hoveredRoute.coordinates.length / 2);
        const [lng, lat] = hoveredRoute.coordinates[midIndex];
        point = mapRef.current.latLngToContainerPoint([lat, lng]);
      }

      if (point) {
        const newPos = { x: point.x, y: point.y };
        if (!tooltipPositionRef.current ||
            Math.abs(tooltipPositionRef.current.x - newPos.x) > 1 ||
            Math.abs(tooltipPositionRef.current.y - newPos.y) > 1) {
          tooltipPositionRef.current = newPos;
          setTooltipPosition(newPos);
        }
      } else {
        tooltipPositionRef.current = null;
        setTooltipPosition(null);
      }
    } else {
      tooltipPositionRef.current = null;
      setTooltipPosition(null);
    }
  }, [hoveredMarker, hoveredTower, hoveredRoute, mapRef.current]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative"
      style={{ height: "100%", width: "100%" }}
    >
      {hoveredMarker && tooltipPosition && (
        <div
          className="map-hover-tooltip absolute z-[800] pointer-events-none"
          style={{
            left: Math.max(10, Math.min(tooltipPosition.x - 120, window.innerWidth - 250)),
            top: Math.max(8, Math.min(tooltipPosition.y - 60, window.innerHeight - 300)),
            transform: "none",
          }}
        >
          <div className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 shadow-xl shadow-black/50 w-[240px] max-w-[calc(100vw-20px)]">
            <p className="text-xs font-bold text-white mb-1">{hoveredMarker.dp_number}</p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Franchise:</span>{" "}
              <span className={hoveredMarker.franchise === "GTPL" ? "text-emerald-400" : "text-amber-400"}>
                {hoveredMarker.franchise}
              </span>
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Cable:</span> {hoveredMarker.cable}
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Input Core:</span> {hoveredMarker.input_core_no}
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Power:</span> {hoveredMarker.power_dbm} dBm
            </p>
            {hoveredMarker.cableMeters !== null && (
              <p className="text-xs text-slate-300">
                <span className="font-medium">Cable Length:</span> {Math.round(hoveredMarker.cableMeters)} m
              </p>
            )}
            <p className="text-xs text-slate-300">
              <span className="font-medium">Splitter:</span>{" "}
              {hoveredMarker.outputs.length > 0
                ? `1x${hoveredMarker.outputs.length}`
                : "Nahi laga"}
            </p>
            {hoveredMarker.outputs.map((o) => (
              <p key={o.output_no} className="text-xs text-slate-300">
                Output {o.output_no} · {o.colour} · {o.power_dbm} dBm
              </p>
            ))}
          </div>
        </div>
      )}

      {hoveredTower && tooltipPosition && (
        <div
          className="map-hover-tooltip absolute z-[800] pointer-events-none"
          style={{
            left: Math.max(10, Math.min(tooltipPosition.x - 120, window.innerWidth - 250)),
            top: Math.max(8, Math.min(tooltipPosition.y - 60, window.innerHeight - 300)),
            transform: "none",
          }}
        >
          <div className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 shadow-xl shadow-black/50 w-[240px] max-w-[calc(100vw-20px)]">
            <p className="text-xs font-bold text-white mb-1">{hoveredTower.name}</p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Franchise:</span>{" "}
              <span className={hoveredTower.franchise === "GTPL" ? "text-emerald-400" : "text-amber-400"}>
                {hoveredTower.franchise}
              </span>
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Type:</span> Tower / Main Point
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Lat:</span> {hoveredTower.position[0].toFixed(6)}
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Lng:</span> {hoveredTower.position[1].toFixed(6)}
            </p>
          </div>
        </div>
      )}

      {hoveredRoute && tooltipPosition && (
        <div
          className="map-hover-tooltip absolute z-[800] pointer-events-none"
          style={{
            left: Math.max(10, Math.min(tooltipPosition.x - 120, window.innerWidth - 250)),
            top: Math.max(8, Math.min(tooltipPosition.y - 60, window.innerHeight - 300)),
            transform: "none",
          }}
        >
          <div className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 shadow-xl shadow-black/50 w-[240px] max-w-[calc(100vw-20px)]">
            <p className="text-xs font-bold text-white mb-1">Cable Route</p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Cable:</span> {hoveredRoute.cableName}
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Franchise:</span>{" "}
              <span className={hoveredRoute.franchise === "GTPL" ? "text-emerald-400" : "text-amber-400"}>
                {hoveredRoute.franchise}
              </span>
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">Length:</span> {hoveredRoute.lengthMeters} m
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">From:</span> {hoveredRoute.sourceType === "tower" ? "Tower" : "DP"} ({hoveredRoute.sourceId.slice(0, 8)})
            </p>
            <p className="text-xs text-slate-300">
              <span className="font-medium">To:</span> DP ({hoveredRoute.targetId.slice(0, 8)})
            </p>
          </div>
        </div>
      )}

      {(settingTower || addingMarker) && role === "owner" && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-amber-500/90 text-slate-900 text-sm font-medium shadow-lg animate-pulse">
          {settingTower ? "Click on map to set Tower location" : "Click on map to place new DP"}
        </div>
      )}
    </div>
  );
}