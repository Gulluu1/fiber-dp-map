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

function createLabelIcon(dpNumber: string, franchise: "GTPL" | "RADINET", isSelected: boolean) {
  const colorDark = franchiseColorDark[franchise];
  const size = isSelected ? 28 : 22;

  // Calculate label width: ~7.2px per char at 12px monospace + 16px padding
  const labelWidth = Math.max(dpNumber.length * 7.2 + 16, 140);
  const labelHeight = 26;

  // Pin tip is at geographical point. Label must appear BELOW pin tip.
  // In Leaflet: iconAnchor = pixel in icon that maps to geographical point.
  // Negative iconAnchor Y = icon drawn BELOW geographical point.
  // Label center should be ~15px below pin tip (13px half-height + 2px gap)
  const labelAnchorX = size / 2;
  const labelAnchorY = -(labelHeight / 2 + 2); // -15: label centered 15px below geo point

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

export function Map({
  center,
  zoom,
  onClick,
  onMoveEnd,
  markers,
  selectedMarkerId,
  addingMarker,
}: MapProps) {
  const mapRef = useRef<L.Map | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const pinMarkersRef = useRef<Record<string, L.Marker>>({});
  const labelMarkersRef = useRef<Record<string, L.Marker>>({});
  const clickHandlerRef = useRef<(e: L.LeafletMouseEvent) => void>(() => {});
  const addingMarkerRef = useRef(addingMarker);
  const [hoveredMarkerId, setHoveredMarkerId] = useState<string | null>(null);

  // Keep addingMarkerRef in sync
  useEffect(() => {
    addingMarkerRef.current = addingMarker;
  }, [addingMarker]);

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
      if (addingMarkerRef.current) {
        onClick(e.latlng.lat, e.latlng.lng);
      }
    };
    map.on("click", clickHandlerRef.current);

    // Prevent right-click context menu when adding marker
    map.on("contextmenu", (e: L.LeafletMouseEvent) => {
      if (addingMarkerRef.current) {
        e.originalEvent.preventDefault();
      }
    });

    map.on("moveend", () => {
      const newCenter = map.getCenter();
      const newZoom = map.getZoom();
      onMoveEnd([newCenter.lat, newCenter.lng], newZoom);
    });

    return () => {
      map.off("click", clickHandlerRef.current);
      map.off("contextmenu");
      map.off("moveend");
      // Clean up all markers
      Object.values(pinMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(labelMarkersRef.current).forEach(m => map.removeLayer(m));
      pinMarkersRef.current = {};
      labelMarkersRef.current = {};
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update markers when they change
  useEffect(() => {
    if (!mapRef.current) return;

    const currentIds = new Set(markers.map((m) => m.id));
    const existingPinIds = Object.keys(pinMarkersRef.current);
    const existingLabelIds = Object.keys(labelMarkersRef.current);

    // Remove pin markers that no longer exist
    for (const id of existingPinIds) {
      if (!currentIds.has(id)) {
        const marker = pinMarkersRef.current[id];
        if (marker) {
          mapRef.current?.removeLayer(marker);
          delete pinMarkersRef.current[id];
        }
      }
    }

    // Remove label markers that no longer exist
    for (const id of existingLabelIds) {
      if (!currentIds.has(id)) {
        const marker = labelMarkersRef.current[id];
        if (marker) {
          mapRef.current?.removeLayer(marker);
          delete labelMarkersRef.current[id];
        }
      }
    }

    // Add or update markers
    for (const markerData of markers) {
      const isSelected = markerData.id === selectedMarkerId;

      // Pin marker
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

      // Label marker (always visible, separate from pin)
      let labelMarker = labelMarkersRef.current[markerData.id];
      const labelIcon = createLabelIcon(markerData.dp_number, markerData.franchise, isSelected);

      if (labelMarker) {
        labelMarker.setLatLng(markerData.position as L.LatLngExpression);
        labelMarker.setIcon(labelIcon);
      } else {
        labelMarker = L.marker(markerData.position as L.LatLngExpression, {
          icon: labelIcon,
          interactive: false, // Labels don't need mouse events
        }).addTo(mapRef.current!);
        labelMarkersRef.current[markerData.id] = labelMarker;
      }
    }
  }, [markers, selectedMarkerId]);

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

  // Find hovered marker data
  const hoveredMarker = markers.find((m) => m.id === hoveredMarkerId);

  // Get screen position for tooltip - use ref to avoid flickering
  const tooltipPositionRef = useRef<{ x: number; y: number } | null>(null);
  const [tooltipPosition, setTooltipPosition] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (hoveredMarker && mapRef.current) {
      const point = mapRef.current.latLngToContainerPoint(hoveredMarker.position as L.LatLngExpression);
      const newPos = { x: point.x, y: point.y };
      // Only update if position changed significantly (prevents flickering)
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
  }, [hoveredMarker, mapRef.current]);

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
    </div>
  );
}