"use client";

import { useEffect, useRef } from "react";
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
  const markersRef = useRef<Record<string, L.Marker>>({});
  const clickHandlerRef = useRef<(e: L.LeafletMouseEvent) => void>(() => {});
  const addingMarkerRef = useRef(addingMarker);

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
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update markers when they change
  useEffect(() => {
    if (!mapRef.current) return;

    const currentIds = new Set(markers.map((m) => m.id));
    const existingIds = Object.keys(markersRef.current);

    // Remove markers that no longer exist
    for (const id of existingIds) {
      if (!currentIds.has(id)) {
        const marker = markersRef.current[id];
        if (marker) {
          mapRef.current?.removeLayer(marker);
          delete markersRef.current[id];
        }
      }
    }

    // Add or update markers
    for (const markerData of markers) {
      let marker = markersRef.current[markerData.id];

      const isSelected = markerData.id === selectedMarkerId;
      const icon = createCustomIcon(markerData.franchise, isSelected);

      if (marker) {
        marker.setLatLng(markerData.position as L.LatLngExpression);
        marker.setIcon(icon);
      } else {
        marker = L.marker(markerData.position as L.LatLngExpression, { icon })
          .addTo(mapRef.current!)
          .on("click", markerData.onClick);
        markersRef.current[markerData.id] = marker;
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

  return (
    <div
      ref={containerRef}
      className="w-full h-full"
      style={{ height: "100%", width: "100%" }}
    />
  );
}