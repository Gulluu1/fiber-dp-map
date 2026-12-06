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
    onClick: () => void;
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
  onTowerClick: (tower: any) => void;
  settingTower: boolean;
  role: "owner" | "engineer" | null;
  // Cable route drawing props
  drawingCableRoute?: boolean;
  cableRouteSource?: { type: "tower" | "dp"; id: string; position: [number, number]; franchise: "GTPL" | "RADINET" } | null;
  cableRoutePoints?: [number, number][];
}

const franchiseColors = {
  GTPL: "#10b981",
  RADINET: "#f59e0b",
};

const franchiseColorDark = {
  GTPL: "#059669",
  RADINET: "#d97706",
};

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
  const size = isSelected ? 28 : 22;

  const labelWidth = Math.max(dpNumber.length * 7.2 + 16, 140);
  const labelHeight = 26;

  const labelAnchorX = size / 2;
  const labelAnchorY = -(labelHeight / 2 + 2);

  return L.divIcon({
    className: "dp-label-marker",
    html: `
      <div style="
        white-space: nowrap;
        background: rgba(15, 23, 42, 0.98);
        color: white;
        padding: 4px 8px;
        border-radius: 4px;
        font-size: 12px;
        font-weight: 700;
        font-family: monospace;
        border: 2px solid ${colorDark};
        box-shadow: 0 2px 10px rgba(0,0,0,0.5);
        pointer-events: none;
        width: ${labelWidth}px;
        text-align: center;
      ">
        ${dpNumber}
      </div>
    `,
    iconSize: [labelWidth, labelHeight],
    iconAnchor: [labelAnchorX, labelAnchorY],
    popupAnchor: [0, 0],
  });
}

function createDistanceLabel(text: string, franchise: "GTPL" | "RADINET") {
  const colorDark = franchiseColorDark[franchise];

  return L.divIcon({
    className: "distance-label",
    html: `
      <div style="
        background: rgba(15, 23, 42, 0.95);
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
        transform: translateX(-50%);
      ">
        ${text}
      </div>
    `,
    iconSize: [1, 1],
    iconAnchor: [0, 0],
    popupAnchor: [0, 0],
  });
}

function createTowerLabelIcon(towerNumber: number, franchise: "GTPL" | "RADINET", isSelected: boolean) {
  const colorDark = franchiseColorDark[franchise];
  const labelText = `Tower ${towerNumber} - ${franchise}`;
  const labelWidth = Math.max(labelText.length * 7.2 + 16, 160);
  const labelHeight = 26;
  const size = isSelected ? 32 : 26;

  const labelAnchorX = size / 2;
  const labelAnchorY = -(labelHeight / 2 + 2);

  return L.divIcon({
    className: "tower-label-marker",
    html: `
      <div style="
        white-space: nowrap;
        background: rgba(15, 23, 42, 0.98);
        color: white;
        padding: 4px 8px;
        border-radius: 4px;
        font-size: 12px;
        font-weight: 700;
        font-family: monospace;
        border: 2px solid ${colorDark};
        box-shadow: 0 2px 10px rgba(0,0,0,0.5);
        pointer-events: none;
        width: ${labelWidth}px;
        text-align: center;
      ">
        ${labelText}
      </div>
    `,
    iconSize: [labelWidth, labelHeight],
    iconAnchor: [labelAnchorX, labelAnchorY],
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
}: MapProps) {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pinMarkersRef = useRef<Record<string, L.Marker>>({});
  const labelMarkersRef = useRef<Record<string, L.Marker>>({});
  const towerMarkersRef = useRef<Record<string, L.Marker>>({});
  const towerLabelMarkersRef = useRef<Record<string, L.Marker>>({});
  const cablePolylinesRef = useRef<Record<string, L.Polyline>>({});
  const distanceLabelsRef = useRef<Record<string, L.Marker>>({});
  const drawingPolylineRef = useRef<L.Polyline | null>(null);
  const clickHandlerRef = useRef<(e: L.LeafletMouseEvent) => void>(() => {});
  const onClickRef = useRef(onClick);
  const onMoveEndRef = useRef(onMoveEnd);
  const addingMarkerRef = useRef(addingMarker);
  const settingTowerRef = useRef(settingTower);
  const roleRef = useRef(role);
  const [hoveredMarkerId, setHoveredMarkerId] = useState<string | null>(null);
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);

  // Keep refs updated with latest props
  useEffect(() => { onClickRef.current = onClick; }, [onClick]);
  useEffect(() => { onMoveEndRef.current = onMoveEnd; }, [onMoveEnd]);
  useEffect(() => { addingMarkerRef.current = addingMarker; }, [addingMarker]);
  useEffect(() => { settingTowerRef.current = settingTower; }, [settingTower]);
  useEffect(() => { roleRef.current = role; }, [role]);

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

    clickHandlerRef.current = (e: L.LeafletMouseEvent) => {
      if (settingTowerRef.current && roleRef.current === "owner") {
        onClickRef.current(e.latlng.lat, e.latlng.lng);
      } else if (addingMarkerRef.current) {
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
      Object.values(pinMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(labelMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(towerMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(towerLabelMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(cablePolylinesRef.current).forEach(p => map.removeLayer(p));
      Object.values(distanceLabelsRef.current).forEach(m => map.removeLayer(m));
      pinMarkersRef.current = {};
      labelMarkersRef.current = {};
      towerMarkersRef.current = {};
      towerLabelMarkersRef.current = {};
      cablePolylinesRef.current = {};
      distanceLabelsRef.current = {};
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
        pinMarker.setIcon(pinIcon);
      } else {
        pinMarker = L.marker(markerData.position as L.LatLngExpression, { icon: pinIcon })
          .addTo(mapRef.current!)
          .on("click", markerData.onClick)
          .on("mouseover", () => setHoveredMarkerId(markerData.id))
          .on("mouseout", () => setHoveredMarkerId(null));
        pinMarkersRef.current[markerData.id] = pinMarker;
      }

      let labelMarker = labelMarkersRef.current[markerData.id];
      const labelIcon = createLabelIcon(markerData.dp_number, markerData.franchise, isSelected);

      if (labelMarker) {
        labelMarker.setLatLng(markerData.position as L.LatLngExpression);
        labelMarker.setIcon(labelIcon);
      } else {
        labelMarker = L.marker(markerData.position as L.LatLngExpression, {
          icon: labelIcon,
          interactive: false,
        }).addTo(mapRef.current!);
        labelMarkersRef.current[markerData.id] = labelMarker;
      }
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
        marker.setIcon(icon);
      } else {
        marker = L.marker(tower.position as L.LatLngExpression, { icon })
          .addTo(mapRef.current!)
          .on("click", () => onTowerClick(tower))
          .on("mouseover", () => setHoveredMarkerId(`tower-${tower.id}`))
          .on("mouseout", () => setHoveredMarkerId(null));
        towerMarkersRef.current[tower.id] = marker;
      }

      // Tower label
      let labelMarker = towerLabelMarkersRef.current[tower.id];
      const labelIcon = createTowerLabelIcon(tower.towerNumber, tower.franchise, isSelected);

      if (labelMarker) {
        labelMarker.setLatLng(tower.position as L.LatLngExpression);
        labelMarker.setIcon(labelIcon);
      } else {
        labelMarker = L.marker(tower.position as L.LatLngExpression, {
          icon: labelIcon,
          interactive: false,
        }).addTo(mapRef.current!);
        towerLabelMarkersRef.current[tower.id] = labelMarker;
      }
    }
  }, [towers]);

  // Update cable routes
  useEffect(() => {
    if (!mapRef.current) return;

    const currentIds = new Set(cableRoutes.map((r) => r.id));
    const existingIds = Object.keys(cablePolylinesRef.current);

    for (const id of existingIds) {
      if (!currentIds.has(id)) {
        const polyline = cablePolylinesRef.current[id];
        if (polyline) {
          mapRef.current?.removeLayer(polyline);
          delete cablePolylinesRef.current[id];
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
      const colorDark = franchiseColorDark[route.franchise];

      let polyline = cablePolylinesRef.current[route.id];
      // Convert [lng, lat] to [lat, lng] for Leaflet
      const latLngs = route.coordinates.map(([lng, lat]) => [lat, lng] as L.LatLngExpression);

      if (polyline) {
        polyline.setLatLngs(latLngs);
        polyline.setStyle({ color, weight: 3 });
      } else {
        polyline = L.polyline(latLngs, {
          color,
          weight: 3,
          opacity: 0.8,
          smoothFactor: 1,
        })
          .addTo(mapRef.current!)
          .on("click", () => onCableRouteClick(route))
          .on("mouseover", () => setHoveredRouteId(route.id))
          .on("mouseout", () => setHoveredRouteId(null));
        cablePolylinesRef.current[route.id] = polyline;
      }

      // Distance label at midpoint
      let label = distanceLabelsRef.current[route.id];
      if (latLngs.length >= 2) {
        const midIndex = Math.floor(latLngs.length / 2);
        const midPoint = latLngs[midIndex];
        const distanceText = `${route.lengthMeters}m`;

        if (label) {
          label.setLatLng(midPoint);
          label.setIcon(createDistanceLabel(distanceText, route.franchise));
        } else {
          label = L.marker(midPoint, {
            icon: createDistanceLabel(distanceText, route.franchise),
            interactive: false,
          }).addTo(mapRef.current!);
          distanceLabelsRef.current[route.id] = label;
        }
      }
    }
  }, [cableRoutes]);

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
  const hoveredRoute = cableRoutes.find((r) => r.id === hoveredRouteId);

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
          className="absolute z-40 pointer-events-none"
          style={{
            left: tooltipPosition.x + 20,
            top: tooltipPosition.y - 60,
            transform: "translateX(-50%)",
          }}
        >
          <div className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 shadow-xl shadow-black/50 min-w-[200px]">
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
          </div>
        </div>
      )}

      {hoveredTower && tooltipPosition && (
        <div
          className="absolute z-40 pointer-events-none"
          style={{
            left: tooltipPosition.x + 20,
            top: tooltipPosition.y - 60,
            transform: "translateX(-50%)",
          }}
        >
          <div className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 shadow-xl shadow-black/50 min-w-[200px]">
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
          className="absolute z-40 pointer-events-none"
          style={{
            left: tooltipPosition.x + 20,
            top: tooltipPosition.y - 60,
            transform: "translateX(-50%)",
          }}
        >
          <div className="bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 shadow-xl shadow-black/50 min-w-[220px]">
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