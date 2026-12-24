"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { routeCentreLatLng, routeLabelRepresentativeIds } from "@/lib/route-label";
import { customerExpiryStatus, customerStatusColors } from "@/lib/customer";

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
  // Hover jaankari point ke upar box mein nahi, page ke fixed side card mein jati hai.
  onHoverInfo?: (info: { kind: "dp" | "tower" | "route" | "customer" | "map-point"; id: string } | null) => void;
  // DP/Tower par right-click: page par Measure from here + View Info menu khulta hai.
  onMarkerContextMenu?: (info: { kind: "dp" | "tower" | "customer" | "map-point"; id: string; x: number; y: number }) => void;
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
  measurePointLabels?: Array<{ name: string; type: "tower" | "dp" | "road" | "customer" | "pole" | "joint" }>;
  measureSegments?: number[];
  totalMeasureLength?: number;
  onFinishMeasure?: () => void;
  onCancelMeasure?: () => void;
  // Customer Point props
  customers?: Array<{
    id: string;
    name: string;
    franchise: "GTPL" | "RADINET";
    position: [number, number];
    expiryDate: string | null;
    dpPosition: [number, number] | null;
    // DP se ghar tak draw ki hui cable line ke points [lat, lng].
    routeCoordinates?: [number, number][];
    routeLengthMeters?: number | null;
  }>;
  selectedCustomerId?: string | null;
  onCustomerClick?: (customerId: string) => void;
  showCustomerLines?: boolean;
  addingCustomer?: boolean;
  // Customer cable line draw/edit/extend chal raha ho to uske points.
  customerRouteDraft?: { customerId: string; mode: "draw" | "edit" | "extend"; coordinates: [number, number][] } | null;
  onCustomerRoutePointMove?: (index: number, lat: number, lng: number) => void;
  onCustomerRoutePointRemove?: (index: number) => void;
  onCustomerRouteInsertPoint?: (index: number, lat: number, lng: number) => void;
  // Pole / Joint point props
  mapPoints?: Array<{
    id: string;
    kind: "pole" | "joint";
    name: string | null;
    position: [number, number];
  }>;
  selectedMapPointId?: string | null;
  onMapPointClick?: (id: string) => void;
  addingMapPoint?: boolean;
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
  // Bada square box marker — measuring point isko dhak nahi pata.
  const size = isSelected ? 44 : 38;
  const borderSize = isSelected ? 4 : 3;

  return L.divIcon({
    className: "custom-dp-marker",
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 10px;
        background: ${color};
        border: ${borderSize}px solid ${colorDark};
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 3px 10px rgba(0,0,0,0.45);
        box-sizing: border-box;
        cursor: pointer;
      ">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/>
          <circle cx="12" cy="10" r="3"/>
        </svg>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function createTowerIcon(franchise: "GTPL" | "RADINET", isSelected: boolean) {
  const color = franchiseColors[franchise];
  const colorDark = franchiseColorDark[franchise];
  // Bada square box marker — measuring point isko dhak nahi pata.
  const size = isSelected ? 48 : 42;

  return L.divIcon({
    className: "tower-marker",
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 10px;
        background: ${color};
        border: 3px solid ${colorDark};
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 3px 12px rgba(0,0,0,0.5);
        box-sizing: border-box;
        cursor: pointer;
      ">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="6.5" r="1.4" fill="white" stroke="none"/>
          <path d="M8.8 3.8a4.6 4.6 0 0 0 0 5.4M15.2 3.8a4.6 4.6 0 0 1 0 5.4"/>
          <path d="M12 8.5 6.8 21M12 8.5l5.2 12.5"/>
          <path d="M9.6 14.5h4.8M8.4 17.8h7.2"/>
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
  const labelWidth = Math.round(labelText.length * 8.5 + 22);
  const labelHeight = 28;

  return L.divIcon({
    className: "dp-label-marker",
    html: `
      <div style="
        white-space: nowrap;
        background: rgba(20, 38, 26, 0.96);
        color: white;
        padding: 4px 10px;
        border-radius: 8px;
        font-size: 13px;
        font-weight: 700;
        font-family: monospace;
        border: 2px solid ${colorDark};
        box-shadow: 0 2px 10px rgba(0,0,0,0.4);
        cursor: pointer;
        width: ${labelWidth}px;
        text-align: center;
        box-sizing: border-box;
      ">
        ${labelText}
      </div>
    `,
    iconSize: [labelWidth, labelHeight],
    iconAnchor: [labelWidth / 2, -24],
    popupAnchor: [0, 0],
  });
}

function createDistanceLabel(text: string, franchise: "GTPL" | "RADINET") {
  const colorDark = franchiseColorDark[franchise];
  const labelWidth = Math.max(64, Math.round(text.length * 8.5 + 24));
  const labelHeight = 28;

  return L.divIcon({
    className: "distance-label",
    html: `
      <div style="
        background: rgba(20, 38, 26, 0.97);
        color: white;
        padding: 4px 9px;
        border-radius: 8px;
        font-size: 12px;
        line-height: 16px;
        font-weight: 700;
        font-family: monospace;
        border: 2px solid ${colorDark};
        box-shadow: 0 2px 8px rgba(0,0,0,0.45);
        cursor: pointer;
        white-space: nowrap;
        text-align: center;
        width: ${labelWidth}px;
        height: ${labelHeight}px;
        box-sizing: border-box;
      ">
        ${text}
      </div>
    `,
    iconSize: [labelWidth, labelHeight],
    // Label ka centre hi line ke centre par rahe; endpoint/marker se offset nahi.
    iconAnchor: [labelWidth / 2, labelHeight / 2],
    popupAnchor: [0, 0],
  });
}

function createTowerLabelIcon(towerNumber: number, franchise: "GTPL" | "RADINET", isSelected: boolean) {
  const colorDark = franchiseColorDark[franchise];
  const labelText = `Tower ${towerNumber}`;
  const labelWidth = Math.round(labelText.length * 8.5 + 22);
  const labelHeight = 28;

  return L.divIcon({
    className: "tower-label-marker",
    html: `
      <div style="
        white-space: nowrap;
        background: rgba(20, 38, 26, 0.96);
        color: white;
        padding: 4px 10px;
        border-radius: 8px;
        font-size: 13px;
        font-weight: 700;
        font-family: monospace;
        border: 2px solid ${colorDark};
        box-shadow: 0 2px 10px rgba(0,0,0,0.4);
        cursor: pointer;
        width: ${labelWidth}px;
        text-align: center;
        box-sizing: border-box;
      ">
        ${labelText}
      </div>
    `,
    iconSize: [labelWidth, labelHeight],
    iconAnchor: [labelWidth / 2, -26],
    popupAnchor: [0, 0],
  });
}


function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Customer marker: DP/Tower se chhota gol ghar wala nishaan.
// Rang expiry se: laal = nikal gayi/3 din, peela = 7 din, hara = theek, aasmaani = expiry nahi.
function createCustomerIcon(expiryDate: string | null, isSelected: boolean) {
  const status = customerExpiryStatus(expiryDate);
  const colors = customerStatusColors[status];
  const size = isSelected ? 36 : 28;

  return L.divIcon({
    className: "customer-marker",
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 9999px;
        background: ${colors.bg};
        border: ${isSelected ? 3 : 2}px solid ${colors.border};
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 8px rgba(0,0,0,0.45);
        box-sizing: border-box;
        cursor: pointer;
      ">
        <svg width="${isSelected ? 19 : 15}" height="${isSelected ? 19 : 15}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M3 10.5 12 3l9 7.5"/>
          <path d="M5 9.5V21h14V9.5"/>
          <path d="M9.5 21v-6h5v6"/>
        </svg>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function createCustomerLabelIcon(name: string, expiryDate: string | null) {
  const status = customerExpiryStatus(expiryDate);
  const colors = customerStatusColors[status];
  const labelText = escapeHtml(name);
  const labelWidth = Math.min(190, Math.max(54, Math.round(name.length * 7 + 18)));
  const labelHeight = 22;

  return L.divIcon({
    className: "customer-label-marker",
    html: `
      <div style="
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        background: rgba(20, 38, 26, 0.94);
        color: white;
        padding: 2px 8px;
        border-radius: 7px;
        font-size: 11px;
        line-height: 16px;
        font-weight: 700;
        border: 1.5px solid ${colors.border};
        box-shadow: 0 2px 8px rgba(0,0,0,0.4);
        cursor: pointer;
        width: ${labelWidth}px;
        text-align: center;
        box-sizing: border-box;
      ">
        ${labelText}
      </div>
    `,
    iconSize: [labelWidth, labelHeight],
    iconAnchor: [labelWidth / 2, -17],
    popupAnchor: [0, 0],
  });
}

// Pole marker: DP/Tower/Customer se alag — chhota slate gol, beech mein pole nishaan.
// Joint marker: narangi heera (diamond) aakar, taaki line par turant pehchana jaye.
function createMapPointIcon(kind: "pole" | "joint", isSelected: boolean) {
  if (kind === "joint") {
    const size = isSelected ? 30 : 24;
    return L.divIcon({
      className: "joint-marker",
      html: `
        <div style="
          width: ${size}px;
          height: ${size}px;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        ">
          <div style="
            width: ${Math.round(size * 0.72)}px;
            height: ${Math.round(size * 0.72)}px;
            background: #f97316;
            border: ${isSelected ? 3 : 2}px solid #9a3412;
            border-radius: 4px;
            transform: rotate(45deg);
            box-shadow: 0 2px 8px rgba(0,0,0,0.45);
            box-sizing: border-box;
          "></div>
        </div>
      `,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -size / 2],
    });
  }
  const size = isSelected ? 32 : 26;
  return L.divIcon({
    className: "pole-marker",
    html: `
      <div style="
        width: ${size}px;
        height: ${size}px;
        border-radius: 9999px;
        background: #475569;
        border: ${isSelected ? 3 : 2}px solid #1e293b;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 2px 8px rgba(0,0,0,0.45);
        box-sizing: border-box;
        cursor: pointer;
      ">
        <svg width="${isSelected ? 17 : 14}" height="${isSelected ? 17 : 14}" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round">
          <path d="M12 3v18"/>
          <path d="M5 6h14"/>
          <path d="M7 10h10"/>
        </svg>
      </div>
    `,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function createMapPointLabelIcon(name: string, kind: "pole" | "joint") {
  const labelText = escapeHtml(name);
  const labelWidth = Math.min(190, Math.max(54, Math.round(name.length * 7 + 18)));
  const labelHeight = 22;
  const border = kind === "joint" ? "#9a3412" : "#334155";
  return L.divIcon({
    className: "map-point-label-marker",
    html: `
      <div style="
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        background: rgba(20, 38, 26, 0.94);
        color: white;
        padding: 2px 8px;
        border-radius: 7px;
        font-size: 11px;
        line-height: 16px;
        font-weight: 700;
        border: 1.5px solid ${border};
        box-shadow: 0 2px 8px rgba(0,0,0,0.4);
        cursor: pointer;
        width: ${labelWidth}px;
        text-align: center;
        box-sizing: border-box;
      ">
        ${labelText}
      </div>
    `,
    iconSize: [labelWidth, labelHeight],
    iconAnchor: [labelWidth / 2, -16],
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
  onHoverInfo,
  onMarkerContextMenu,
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
  customers = [],
  selectedCustomerId = null,
  onCustomerClick,
  showCustomerLines = true,
  addingCustomer = false,
  customerRouteDraft = null,
  onCustomerRoutePointMove,
  onCustomerRoutePointRemove,
  onCustomerRouteInsertPoint,
  mapPoints = [],
  selectedMapPointId = null,
  onMapPointClick,
  addingMapPoint = false,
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
  const customerMarkersRef = useRef<Record<string, L.Marker>>({});
  const customerLabelMarkersRef = useRef<Record<string, L.Marker>>({});
  const customerLinesRef = useRef<Record<string, L.Polyline>>({});
  const customerHitLinesRef = useRef<Record<string, L.Polyline>>({});
  const customerDistanceLabelsRef = useRef<Record<string, L.Marker>>({});
  const customerDraftLineRef = useRef<L.Polyline | null>(null);
  const customerDraftHitLineRef = useRef<L.Polyline | null>(null);
  const customerDraftPointMarkersRef = useRef<L.Marker[]>([]);
  const mapPointMarkersRef = useRef<Record<string, L.Marker>>({});
  const mapPointLabelMarkersRef = useRef<Record<string, L.Marker>>({});
  const onMapPointClickRef = useRef(onMapPointClick);
  useEffect(() => { onMapPointClickRef.current = onMapPointClick; }, [onMapPointClick]);
  const addingMapPointRef = useRef(addingMapPoint);
  useEffect(() => { addingMapPointRef.current = addingMapPoint; }, [addingMapPoint]);
  const [currentZoom, setCurrentZoom] = useState(zoom);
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
  const [hoveredRouteId, setHoveredRouteId] = useState<string | null>(null);
  const onHoverInfoRef = useRef(onHoverInfo);
  useEffect(() => { onHoverInfoRef.current = onHoverInfo; }, [onHoverInfo]);
  const onMarkerContextMenuRef = useRef(onMarkerContextMenu);
  const onCustomerClickRef = useRef(onCustomerClick);
  useEffect(() => { onCustomerClickRef.current = onCustomerClick; }, [onCustomerClick]);
  const addingCustomerRef = useRef(addingCustomer);
  useEffect(() => { addingCustomerRef.current = addingCustomer; }, [addingCustomer]);
  const customerRouteDraftRef = useRef(customerRouteDraft);
  useEffect(() => { customerRouteDraftRef.current = customerRouteDraft; }, [customerRouteDraft]);
  const onCustomerRoutePointMoveRef = useRef(onCustomerRoutePointMove);
  useEffect(() => { onCustomerRoutePointMoveRef.current = onCustomerRoutePointMove; }, [onCustomerRoutePointMove]);
  const onCustomerRoutePointRemoveRef = useRef(onCustomerRoutePointRemove);
  useEffect(() => { onCustomerRoutePointRemoveRef.current = onCustomerRoutePointRemove; }, [onCustomerRoutePointRemove]);
  const onCustomerRouteInsertPointRef = useRef(onCustomerRouteInsertPoint);
  useEffect(() => { onCustomerRouteInsertPointRef.current = onCustomerRouteInsertPoint; }, [onCustomerRouteInsertPoint]);
  useEffect(() => { onMarkerContextMenuRef.current = onMarkerContextMenu; }, [onMarkerContextMenu]);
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
    if (selectedRouteId || editingRouteId) {
      setHoveredRouteId(null);
      onHoverInfoRef.current?.(null);
    }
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

    // Meter label DP/Tower marker aur unke naam wale dabbon se hamesha upar
    // rahe. Sirf zIndexOffset kaafi nahi hota kyunki Leaflet marker ki screen
    // Y position bhi z-index mein jodta hai; alag pane isse pakka karta hai.
    if (!map.getPane("distance-labels")) {
      const distanceLabelPane = map.createPane("distance-labels");
      distanceLabelPane.style.zIndex = "660";
    }

    mapRef.current = map;
    setMapReady(true);

    // Test-only: expose map on window for Playwright tests (dev mode)
    if (process.env.NODE_ENV === 'development') {
      (window as any).__TEST_LEAFLET_MAP__ = map;
    }

    clickHandlerRef.current = (e: L.LeafletMouseEvent) => {
      // Customer aur Pole/Joint jodna Owner + Engineer dono kar sakte hain,
      // customer cable draft bhi map click mangta hai — ye teeno pehle aage jayein.
      if (addingCustomerRef.current || addingMapPointRef.current || customerRouteDraftRef.current) {
        onClickRef.current(e.latlng.lat, e.latlng.lng);
        return;
      }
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
      setCurrentZoom(newZoom);
      onMoveEndRef.current([newCenter.lat, newCenter.lng], newZoom);
    });
    map.on("zoomend", () => setCurrentZoom(map.getZoom()));

    return () => {
      map.off("click", clickHandlerRef.current);
      map.off("contextmenu");
      map.off("moveend");
      map.off("zoomend");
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
      Object.values(customerMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(customerLabelMarkersRef.current).forEach(m => map.removeLayer(m));
      Object.values(customerLinesRef.current).forEach(p => map.removeLayer(p));
      Object.values(customerHitLinesRef.current).forEach(p => map.removeLayer(p));
      Object.values(customerDistanceLabelsRef.current).forEach(m => map.removeLayer(m));
      if (customerDraftLineRef.current) map.removeLayer(customerDraftLineRef.current);
      if (customerDraftHitLineRef.current) map.removeLayer(customerDraftHitLineRef.current);
      customerDraftPointMarkersRef.current.forEach(m => map.removeLayer(m));
      pinMarkersRef.current = {};
      labelMarkersRef.current = {};
      towerMarkersRef.current = {};
      towerLabelMarkersRef.current = {};
      cablePolylinesRef.current = {};
      cableHitPolylinesRef.current = {};
      distanceLabelsRef.current = {};
      customerMarkersRef.current = {};
      customerLabelMarkersRef.current = {};
      customerLinesRef.current = {};
      customerHitLinesRef.current = {};
      customerDistanceLabelsRef.current = {};
      customerDraftLineRef.current = null;
      customerDraftHitLineRef.current = null;
      customerDraftPointMarkersRef.current = [];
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
        pinMarker = L.marker(markerData.position as L.LatLngExpression, {
          icon: pinIcon,
          zIndexOffset: 1100,
        }).addTo(mapRef.current!);
        pinMarkersRef.current[markerData.id] = pinMarker;
      }
      pinMarker.setZIndexOffset(1100);
      pinMarker.off("click");
      pinMarker.off("mouseover");
      pinMarker.off("mouseout");
      pinMarker.off("contextmenu");
      pinMarker.on("contextmenu", (e: L.LeafletMouseEvent) => {
        e.originalEvent.preventDefault();
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        onMarkerContextMenuRef.current?.({
          kind: "dp",
          id: markerData.id,
          x: e.originalEvent.clientX,
          y: e.originalEvent.clientY,
        });
      });
      pinMarker.on("click", (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        if (addingMapPointRef.current) { onClickRef.current(e.latlng.lat, e.latlng.lng); return; }
        markerData.onClick(e);
      });
      pinMarker.on("mouseover", () => onHoverInfoRef.current?.({ kind: "dp", id: markerData.id }));
      pinMarker.on("mouseout", () => onHoverInfoRef.current?.(null));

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
          zIndexOffset: 1150,
        }).addTo(mapRef.current!);
        labelMarkersRef.current[markerData.id] = labelMarker;
      }
      labelMarker.setZIndexOffset(1150);
      // DP label tap/click karne se bhi wahi side panel khule jo marker se khulta hai.
      labelMarker.off("click");
      labelMarker.off("mouseover");
      labelMarker.off("mouseout");
      labelMarker.off("contextmenu");
      labelMarker.on("contextmenu", (e: L.LeafletMouseEvent) => {
        e.originalEvent.preventDefault();
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        onMarkerContextMenuRef.current?.({
          kind: "dp",
          id: markerData.id,
          x: e.originalEvent.clientX,
          y: e.originalEvent.clientY,
        });
      });
      labelMarker.on("click", (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        if (addingMapPointRef.current) { onClickRef.current(e.latlng.lat, e.latlng.lng); return; }
        markerData.onClick(e);
      });
      labelMarker.on("mouseover", () => onHoverInfoRef.current?.({ kind: "dp", id: markerData.id }));
      labelMarker.on("mouseout", () => onHoverInfoRef.current?.(null));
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
        marker = L.marker(tower.position as L.LatLngExpression, {
          icon,
          zIndexOffset: 1100,
        }).addTo(mapRef.current!);
        towerMarkersRef.current[tower.id] = marker;
      }
      marker.setZIndexOffset(1100);
      marker.off("click");
      marker.off("mouseover");
      marker.off("mouseout");
      marker.off("contextmenu");
      marker.on("contextmenu", (e: L.LeafletMouseEvent) => {
        e.originalEvent.preventDefault();
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        onMarkerContextMenuRef.current?.({
          kind: "tower",
          id: tower.id,
          x: e.originalEvent.clientX,
          y: e.originalEvent.clientY,
        });
      });
      marker.on("click", (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        if (addingMapPointRef.current) { onClickRef.current(e.latlng.lat, e.latlng.lng); return; }
        onTowerClick(tower, e);
      });
      marker.on("mouseover", () => onHoverInfoRef.current?.({ kind: "tower", id: tower.id }));
      marker.on("mouseout", () => onHoverInfoRef.current?.(null));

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
          zIndexOffset: 1150,
        }).addTo(mapRef.current!);
        towerLabelMarkersRef.current[tower.id] = labelMarker;
      }
      labelMarker.setZIndexOffset(1150);
      // Tower label tap/click karne se bhi Tower side panel khule.
      labelMarker.off("click");
      labelMarker.off("mouseover");
      labelMarker.off("mouseout");
      labelMarker.off("contextmenu");
      labelMarker.on("contextmenu", (e: L.LeafletMouseEvent) => {
        e.originalEvent.preventDefault();
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        onMarkerContextMenuRef.current?.({
          kind: "tower",
          id: tower.id,
          x: e.originalEvent.clientX,
          y: e.originalEvent.clientY,
        });
      });
      labelMarker.on("click", (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        if (addingMapPointRef.current) { onClickRef.current(e.latlng.lat, e.latlng.lng); return; }
        onTowerClick(tower, e);
      });
      labelMarker.on("mouseover", () => onHoverInfoRef.current?.({ kind: "tower", id: tower.id }));
      labelMarker.on("mouseout", () => onHoverInfoRef.current?.(null));
    }
  }, [towers, onTowerClick]);


  // Update customer markers + DP se ghar tak cable line.
  // Draw ki hui line ho to wahi (solid, centre metre label ke saath),
  // na ho to seedhi dashed drop line.
  useEffect(() => {
    if (!mapRef.current) return;

    const currentIds = new Set(customers.map((c) => c.id));
    const prune = (record: Record<string, L.Layer>) => {
      for (const id of Object.keys(record)) {
        if (!currentIds.has(id)) {
          mapRef.current?.removeLayer(record[id]);
          delete record[id];
        }
      }
    };
    prune(customerMarkersRef.current);
    prune(customerLabelMarkersRef.current);
    prune(customerLinesRef.current);
    prune(customerHitLinesRef.current);
    prune(customerDistanceLabelsRef.current);

    // Naam ka label paas wale zoom par hi dikhe, door se map saaf rahe.
    const showLabels = currentZoom >= 16;

    for (const customer of customers) {
      const isSelected = customer.id === selectedCustomerId;
      const status = customerExpiryStatus(customer.expiryDate);
      const isDraftingThis = customerRouteDraft?.customerId === customer.id;
      const handleCustomerClick = (e: L.LeafletMouseEvent) => {
        if (addingMapPointRef.current) {
          L.DomEvent.stopPropagation(e.originalEvent);
          onClickRef.current(e.latlng.lat, e.latlng.lng);
          return;
        }
        if (
          editingRouteIdRef.current ||
          drawingCableRouteRef.current ||
          settingTowerRef.current ||
          addingMarkerRef.current ||
          addingCustomerRef.current ||
          customerRouteDraftRef.current
        ) {
          return;
        }
        // Measure chal raha ho to customer point measure mein jud jaye.
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        onCustomerClickRef.current?.(customer.id);
      };
      const handleCustomerContextMenu = (e: L.LeafletMouseEvent) => {
        if (customerRouteDraftRef.current || editingRouteIdRef.current) return;
        L.DomEvent.stopPropagation(e.originalEvent);
        e.originalEvent.preventDefault();
        onHoverInfoRef.current?.(null);
        onMarkerContextMenuRef.current?.({
          kind: "customer",
          id: customer.id,
          x: e.originalEvent.clientX,
          y: e.originalEvent.clientY,
        });
      };
      const handleCustomerMouseOver = () => {
        if (customerRouteDraftRef.current || editingRouteIdRef.current || measuringRef.current) return;
        onHoverInfoRef.current?.({ kind: "customer", id: customer.id });
      };
      const handleCustomerMouseOut = () => onHoverInfoRef.current?.(null);
      const bindCustomerEvents = (layer: L.Marker | L.Polyline) => {
        layer.off("click");
        layer.off("contextmenu");
        layer.off("mouseover");
        layer.off("mouseout");
        layer.on("click", handleCustomerClick);
        layer.on("contextmenu", handleCustomerContextMenu);
        layer.on("mouseover", handleCustomerMouseOver);
        layer.on("mouseout", handleCustomerMouseOut);
      };

      let marker = customerMarkersRef.current[customer.id];
      const icon = createCustomerIcon(customer.expiryDate, isSelected);
      if (marker) {
        marker.setLatLng(customer.position as L.LatLngExpression);
        const iconKey = `customer-${status}-${isSelected}`;
        if ((marker as unknown as { __iconKey?: string }).__iconKey !== iconKey) {
          marker.setIcon(icon);
          (marker as unknown as { __iconKey?: string }).__iconKey = iconKey;
        }
      } else {
        marker = L.marker(customer.position as L.LatLngExpression, {
          icon,
          zIndexOffset: 1000,
        }).addTo(mapRef.current!);
        customerMarkersRef.current[customer.id] = marker;
      }
      marker.setZIndexOffset(isSelected ? 1120 : 1000);
      bindCustomerEvents(marker);

      // Naam label (zoom paas ho ya customer chuna ho)
      let labelMarker = customerLabelMarkersRef.current[customer.id];
      if (showLabels || isSelected) {
        const labelIcon = createCustomerLabelIcon(customer.name, customer.expiryDate);
        if (labelMarker) {
          labelMarker.setLatLng(customer.position as L.LatLngExpression);
          const labelKey = `customerlabel-${customer.name}-${status}`;
          if ((labelMarker as unknown as { __iconKey?: string }).__iconKey !== labelKey) {
            labelMarker.setIcon(labelIcon);
            (labelMarker as unknown as { __iconKey?: string }).__iconKey = labelKey;
          }
        } else {
          labelMarker = L.marker(customer.position as L.LatLngExpression, {
            icon: labelIcon,
            interactive: true,
            keyboard: false,
            zIndexOffset: 1010,
          }).addTo(mapRef.current!);
          customerLabelMarkersRef.current[customer.id] = labelMarker;
        }
        labelMarker.setZIndexOffset(1010);
        bindCustomerEvents(labelMarker);
      } else if (labelMarker) {
        mapRef.current?.removeLayer(labelMarker);
        delete customerLabelMarkersRef.current[customer.id];
      }

      // Cable line: draw ki hui ho to solid + centre metre label,
      // na ho to DP se seedhi dashed line. Draft chal raha ho to purani
      // line chhupa do, draft wali preview dikhegi.
      const drawnCoords = customer.routeCoordinates && customer.routeCoordinates.length >= 2
        ? customer.routeCoordinates
        : null;
      let line = customerLinesRef.current[customer.id];
      let hitLine = customerHitLinesRef.current[customer.id];
      let distanceLabel = customerDistanceLabelsRef.current[customer.id];

      if (showCustomerLines && !isDraftingThis && (drawnCoords || customer.dpPosition)) {
        const latLngs = (drawnCoords || [customer.dpPosition!, customer.position]) as L.LatLngExpression[];
        const lineColor = drawnCoords
          ? franchiseColors[customer.franchise]
          : customerStatusColors[status].border;
        if (line) {
          line.setLatLngs(latLngs);
          line.setStyle({
            color: lineColor,
            weight: drawnCoords ? (isSelected ? 5 : 3) : isSelected ? 2.5 : 1.5,
            opacity: drawnCoords ? 1 : isSelected ? 0.95 : 0.55,
            dashArray: drawnCoords ? undefined : "5, 5",
          });
        } else {
          line = L.polyline(latLngs, {
            color: lineColor,
            weight: drawnCoords ? (isSelected ? 5 : 3) : isSelected ? 2.5 : 1.5,
            opacity: drawnCoords ? 1 : isSelected ? 0.95 : 0.55,
            dashArray: drawnCoords ? undefined : "5, 5",
            interactive: !!drawnCoords,
            className: "cable-route-line",
          }).addTo(mapRef.current!);
          customerLinesRef.current[customer.id] = line;
        }
        line.options.interactive = !!drawnCoords;
        if (drawnCoords) bindCustomerEvents(line);

        // Chauda invisible tap target, taaki patli line mobile par aasani se dabey.
        if (drawnCoords) {
          if (hitLine) {
            hitLine.setLatLngs(latLngs);
          } else {
            hitLine = L.polyline(latLngs, {
              color: lineColor,
              weight: 28,
              opacity: 0.01,
              className: "cable-route-hit",
            }).addTo(mapRef.current!);
            customerHitLinesRef.current[customer.id] = hitLine;
          }
          bindCustomerEvents(hitLine);
          hitLine.bringToFront();
          line.bringToFront();
        } else if (hitLine) {
          mapRef.current?.removeLayer(hitLine);
          delete customerHitLinesRef.current[customer.id];
        }

        // Ek hi metre label, line ke bilkul centre mein, marker ke peeche kabhi nahi.
        if (drawnCoords && customer.routeLengthMeters != null) {
          const centrePoint = routeCentreLatLng(
            drawnCoords.map(([lat, lng]) => [lng, lat] as [number, number])
          );
          if (centrePoint) {
            const distanceText = `${customer.routeLengthMeters}m`;
            if (distanceLabel) {
              distanceLabel.setLatLng(centrePoint);
              distanceLabel.setIcon(createDistanceLabel(distanceText, customer.franchise));
              if (distanceLabel.options.pane !== "distance-labels") {
                mapRef.current?.removeLayer(distanceLabel);
                distanceLabel.options.pane = "distance-labels";
                distanceLabel.addTo(mapRef.current!);
              }
            } else {
              distanceLabel = L.marker(centrePoint, {
                pane: "distance-labels",
                zIndexOffset: 1000,
                icon: createDistanceLabel(distanceText, customer.franchise),
                interactive: true,
                keyboard: false,
              }).addTo(mapRef.current!);
              customerDistanceLabelsRef.current[customer.id] = distanceLabel;
            }
            distanceLabel.setZIndexOffset(1000);
            bindCustomerEvents(distanceLabel);
          }
        } else if (distanceLabel) {
          mapRef.current?.removeLayer(distanceLabel);
          delete customerDistanceLabelsRef.current[customer.id];
        }
      } else {
        if (line) {
          mapRef.current?.removeLayer(line);
          delete customerLinesRef.current[customer.id];
        }
        if (hitLine) {
          mapRef.current?.removeLayer(hitLine);
          delete customerHitLinesRef.current[customer.id];
        }
        if (distanceLabel) {
          mapRef.current?.removeLayer(distanceLabel);
          delete customerDistanceLabelsRef.current[customer.id];
        }
      }
    }
  }, [customers, selectedCustomerId, showCustomerLines, currentZoom, customerRouteDraft]);

  // Pole / Joint point: chhote marker, naam zoom 16+ par ya chune hue par.
  useEffect(() => {
    if (!mapRef.current) return;
    const currentIds = new Set(mapPoints.map((point) => point.id));
    for (const id of Object.keys(mapPointMarkersRef.current)) {
      if (!currentIds.has(id)) {
        mapRef.current.removeLayer(mapPointMarkersRef.current[id]);
        delete mapPointMarkersRef.current[id];
      }
    }
    for (const id of Object.keys(mapPointLabelMarkersRef.current)) {
      if (!currentIds.has(id)) {
        mapRef.current.removeLayer(mapPointLabelMarkersRef.current[id]);
        delete mapPointLabelMarkersRef.current[id];
      }
    }
    const bindMapPointEvents = (layer: L.Marker, pointId: string) => {
      layer.off("click");
      layer.off("contextmenu");
      layer.off("mouseover");
      layer.off("mouseout");
      layer.on("click", (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        if (addingMapPointRef.current) { onClickRef.current(e.latlng.lat, e.latlng.lng); return; }
        onMapPointClickRef.current?.(pointId);
      });
      layer.on("contextmenu", (e: L.LeafletMouseEvent) => {
        e.originalEvent.preventDefault();
        L.DomEvent.stopPropagation(e.originalEvent);
        onHoverInfoRef.current?.(null);
        onMarkerContextMenuRef.current?.({
          kind: "map-point",
          id: pointId,
          x: e.originalEvent.clientX,
          y: e.originalEvent.clientY,
        });
      });
      layer.on("mouseover", () => onHoverInfoRef.current?.({ kind: "map-point", id: pointId }));
      layer.on("mouseout", () => onHoverInfoRef.current?.(null));
    };
    for (const point of mapPoints) {
      const isSelected = point.id === selectedMapPointId;
      let marker = mapPointMarkersRef.current[point.id];
      if (!marker) {
        marker = L.marker(point.position, {
          icon: createMapPointIcon(point.kind, isSelected),
          zIndexOffset: 400,
        }).addTo(mapRef.current);
        mapPointMarkersRef.current[point.id] = marker;
      } else {
        marker.setLatLng(point.position);
        marker.setIcon(createMapPointIcon(point.kind, isSelected));
      }
      bindMapPointEvents(marker, point.id);
      const showLabel = !!point.name && (currentZoom >= 16 || isSelected);
      const existingLabel = mapPointLabelMarkersRef.current[point.id];
      if (showLabel && point.name) {
        if (!existingLabel) {
          const label = L.marker(point.position, {
            icon: createMapPointLabelIcon(point.name, point.kind),
            zIndexOffset: 390,
          }).addTo(mapRef.current);
          mapPointLabelMarkersRef.current[point.id] = label;
          bindMapPointEvents(label, point.id);
        } else {
          existingLabel.setLatLng(point.position);
          existingLabel.setIcon(createMapPointLabelIcon(point.name, point.kind));
          bindMapPointEvents(existingLabel, point.id);
        }
      } else if (existingLabel) {
        mapRef.current.removeLayer(existingLabel);
        delete mapPointLabelMarkersRef.current[point.id];
      }
    }
  }, [mapPoints, selectedMapPointId, currentZoom]);

  // Customer cable line draft preview: draw/edit/extend ke points.
  // Beech wale points kheench sakte ho, point par right-click se hata sakte ho,
  // line par click se naya point jud jata hai. DP aur ghar wale sire pakke rehte hain.
  useEffect(() => {
    if (!mapRef.current) return;
    const clearDraft = () => {
      if (customerDraftLineRef.current) {
        mapRef.current?.removeLayer(customerDraftLineRef.current);
        customerDraftLineRef.current = null;
      }
      if (customerDraftHitLineRef.current) {
        mapRef.current?.removeLayer(customerDraftHitLineRef.current);
        customerDraftHitLineRef.current = null;
      }
      customerDraftPointMarkersRef.current.forEach((m) => mapRef.current?.removeLayer(m));
      customerDraftPointMarkersRef.current = [];
    };
    clearDraft();
    if (!customerRouteDraft || customerRouteDraft.coordinates.length < 2) return;

    const coords = customerRouteDraft.coordinates;
    const customer = customers.find((c) => c.id === customerRouteDraft.customerId);
    const color = customer ? franchiseColors[customer.franchise] : "#38bdf8";

    const hitLine = L.polyline(coords as L.LatLngExpression[], {
      color,
      weight: 28,
      opacity: 0.01,
      className: "cable-route-hit",
    }).addTo(mapRef.current);
    hitLine.on("click", (e: L.LeafletMouseEvent) => {
      if (customerRouteDraftRef.current?.mode === "draw") return;
      L.DomEvent.stopPropagation(e.originalEvent);
      // Sabse paas wale hisse mein naya point jodo.
      let bestIndex = 1;
      let bestDistance = Infinity;
      for (let i = 1; i < coords.length; i += 1) {
        const d = distanceToSegment(e.latlng, coords[i - 1], coords[i]);
        if (d < bestDistance) {
          bestDistance = d;
          bestIndex = i;
        }
      }
      onCustomerRouteInsertPointRef.current?.(bestIndex, e.latlng.lat, e.latlng.lng);
    });
    customerDraftHitLineRef.current = hitLine;

    const line = L.polyline(coords as L.LatLngExpression[], {
      color,
      weight: 4,
      opacity: 1,
      dashArray: customerRouteDraft.mode === "draw" ? "8, 6" : undefined,
      className: "cable-route-line",
      interactive: false,
    }).addTo(mapRef.current);
    customerDraftLineRef.current = line;

    coords.forEach((coord, index) => {
      const isEndpoint = index === 0 || index === coords.length - 1;
      const pointMarker = L.marker(coord as L.LatLngExpression, {
        draggable: !isEndpoint,
        zIndexOffset: 1200,
        icon: L.divIcon({
          className: "customer-route-point",
          html: `<div style="width:${isEndpoint ? 14 : 18}px;height:${isEndpoint ? 14 : 18}px;border-radius:9999px;background:${isEndpoint ? color : "#ffffff"};border:3px solid ${color};box-shadow:0 1px 4px rgba(0,0,0,0.5);cursor:${isEndpoint ? "default" : "grab"};"></div>`,
          iconSize: [isEndpoint ? 14 : 18, isEndpoint ? 14 : 18],
          iconAnchor: [isEndpoint ? 7 : 9, isEndpoint ? 7 : 9],
        }),
      }).addTo(mapRef.current!);
      if (!isEndpoint) {
        pointMarker.on("dragend", () => {
          const latLng = pointMarker.getLatLng();
          onCustomerRoutePointMoveRef.current?.(index, latLng.lat, latLng.lng);
        });
        pointMarker.on("contextmenu", (e: L.LeafletMouseEvent) => {
          L.DomEvent.stopPropagation(e.originalEvent);
          e.originalEvent.preventDefault();
          onCustomerRoutePointRemoveRef.current?.(index);
        });
      }
      customerDraftPointMarkersRef.current.push(pointMarker);
    });

    return clearDraft;
  }, [customerRouteDraft, customers]);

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

    // Ek physical line par sirf ek meter label. Exact duplicate ya ulti
    // geometry wali copy ke liye alag label nahi banega.
    const labelRepresentativeIds = routeLabelRepresentativeIds(cableRoutes);

    for (const route of cableRoutes) {
      const color = franchiseColors[route.franchise];
      const latLngs = route.coordinates.map(([lng, lat]) => [lat, lng] as L.LatLngExpression);
      const handleRouteClick = (e: L.LeafletMouseEvent) => {
        if (addingMapPointRef.current) {
          L.DomEvent.stopPropagation(e.originalEvent);
          onClickRef.current(e.latlng.lat, e.latlng.lng);
          return;
        }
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
        onHoverInfoRef.current?.(null);
        onCableRouteClickRef.current({ id: route.id });
      };
      const handleRouteMouseOver = () => {
        if (
          editingRouteIdRef.current ||
          measuringRef.current ||
          drawingCableRouteRef.current ||
          settingTowerRef.current ||
          addingMarkerRef.current
        ) {
          setHoveredRouteId(null);
          onHoverInfoRef.current?.(null);
          return;
        }
        setHoveredRouteId(route.id);
        if (!selectedRouteIdRef.current) {
          onHoverInfoRef.current?.({ kind: "route", id: route.id });
        }
      };
      const handleRouteMouseOut = () => {
        setHoveredRouteId(null);
        onHoverInfoRef.current?.(null);
      };

      const isRouteActive = selectedRouteId === route.id || hoveredRouteId === route.id;
      let polyline = cablePolylinesRef.current[route.id];
      if (polyline) {
        polyline.setLatLngs(latLngs);
        polyline.setStyle({ color, weight: isRouteActive ? 6 : 3, opacity: 1 });
        polyline.off("click");
        polyline.off("mouseover");
        polyline.off("mouseout");
        polyline.on("click", handleRouteClick);
        polyline.on("mouseover", handleRouteMouseOver);
        polyline.on("mouseout", handleRouteMouseOut);
      } else {
        polyline = L.polyline(latLngs, {
          color,
          weight: isRouteActive ? 6 : 3,
          opacity: 1,
          smoothFactor: 1,
          className: "cable-route-line",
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
          weight: 28,
          opacity: 0.01,
          smoothFactor: 1,
          className: "cable-route-hit",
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

      // Sirf ek meter label, kul lambai ke geometric centre mein. Duplicate
      // copy ka label hata do; edit ho rahi line ka label bhi hata do taaki
      // wo draggable point ke upar aakar use roke nahi.
      let label = distanceLabelsRef.current[route.id];
      const centrePoint =
        labelRepresentativeIds.has(route.id) && editingRouteId !== route.id
          ? routeCentreLatLng(route.coordinates)
          : null;
      if (centrePoint) {
        const distanceText = `${route.lengthMeters}m`;

        if (label) {
          label.setLatLng(centrePoint);
          label.setIcon(createDistanceLabel(distanceText, route.franchise));
          if (label.options.pane !== "distance-labels") {
            mapRef.current?.removeLayer(label);
            label.options.pane = "distance-labels";
            label.addTo(mapRef.current!);
          }
        } else {
          label = L.marker(centrePoint, {
            pane: "distance-labels",
            zIndexOffset: 1000,
            icon: createDistanceLabel(distanceText, route.franchise),
            interactive: true,
            keyboard: false,
          }).addTo(mapRef.current!);
          distanceLabelsRef.current[route.id] = label;
        }
        label.setZIndexOffset(1000);
        // 261m/255m dabbe par click/tap karne se bhi wahi line panel khule.
        label.off("click");
        label.off("mouseover");
        label.off("mouseout");
        label.on("click", handleRouteClick);
        label.on("mouseover", handleRouteMouseOver);
        label.on("mouseout", handleRouteMouseOut);
      } else if (label) {
        mapRef.current?.removeLayer(label);
        delete distanceLabelsRef.current[route.id];
      }
    }
  }, [cableRoutes, mapReady, editingRouteId, selectedRouteId, hoveredRouteId]);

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
        const markerSize = isFirst || isLast ? 12 : 10;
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
                font-size: ${isFirst || isLast ? '8px' : '7px'};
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
          // DP/Tower bade box marker (1100) ke neeche rahe, unhe dhake nahi.
          zIndexOffset: 900,
          interactive: false,
        }).addTo(mapRef.current!);

        measurePointMarkersRef.current.push(marker);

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
              zIndexOffset: 950,
            }).addTo(mapRef.current!);

            measureSegmentLabelsRef.current.push(label);
          }
        });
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

  return (
    <div
      ref={containerRef}
      className="w-full h-full relative"
      style={{ height: "100%", width: "100%" }}
    >
      {(settingTower || addingMarker) && role === "owner" && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-amber-500/90 text-slate-900 text-sm font-medium shadow-lg animate-pulse">
          {settingTower ? "Click on map to set Tower location" : "Click on map to place new DP"}
        </div>
      )}
    </div>
  );
}