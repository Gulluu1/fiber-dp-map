// Customer Point ke type aur expiry rang ka hisaab.
// Map marker, panel aur form teeno yahi use karte hain taaki rang har jagah ek jaisa rahe.

export interface Customer {
  id: string;
  name: string;
  user_id: string | null;
  mobile: string | null;
  franchise: "GTPL" | "RADINET";
  dp_id: string | null;
  output_no: number | null;
  power_dbm: number | null;
  plan_speed: string | null;
  expiry_date: string | null;
  note: string | null;
  latitude: number;
  longitude: number;
  // DP se ghar tak draw ki hui cable line (road/pole ke points).
  // Coordinates GeoJSON order mein hain: [longitude, latitude].
  route_geometry?: { type: "LineString"; coordinates: [number, number][] } | null;
  route_length_meters?: number | null;
  created_at: string;
  updated_at: string;
}

// Franchise value kabhi chhoti/badi ya khaali jagah ke saath aaye to bhi pehchano.
// DP list khaali dikhne wala bug isi se theek hota hai.
export function normalizeFranchise(value: unknown): "GTPL" | "RADINET" | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim().toUpperCase();
  if (cleaned === "GTPL") return "GTPL";
  if (cleaned === "RADINET") return "RADINET";
  return null;
}

// Draw ki hui customer cable line ke points [latitude, longitude] mein.
export function customerRouteLatLngs(customer: Pick<Customer, "route_geometry">): [number, number][] {
  const coords = customer.route_geometry?.coordinates;
  if (!Array.isArray(coords) || coords.length < 2) return [];
  const points: [number, number][] = [];
  for (const coord of coords) {
    if (!Array.isArray(coord) || coord.length < 2) return [];
    const [lng, lat] = coord;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return [];
    points.push([lat, lng]);
  }
  return points;
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const earthRadius = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return earthRadius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// [latitude, longitude] points ki kul lambai metre mein.
export function routeLengthMeters(points: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    total += haversineMeters(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
  }
  return Math.round(total);
}

export type CustomerExpiryStatus = "expired-or-soon" | "soon" | "ok" | "none";

// Expiry tak kitne din bache (aaj = 0, kal = 1, nikal gayi = minus).
export function customerExpiryDaysLeft(expiryDate: string | null, today = new Date()): number | null {
  if (!expiryDate) return null;
  const expiry = new Date(`${expiryDate}T00:00:00`);
  if (Number.isNaN(expiry.getTime())) return null;
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((expiry.getTime() - startOfToday.getTime()) / 86400000);
}

export function customerExpiryStatus(expiryDate: string | null, today = new Date()): CustomerExpiryStatus {
  const daysLeft = customerExpiryDaysLeft(expiryDate, today);
  if (daysLeft === null) return "none";
  if (daysLeft <= 3) return "expired-or-soon";
  if (daysLeft <= 7) return "soon";
  return "ok";
}

// Marker ka rang: laal = expiry nikal gayi ya 3 din ke andar,
// peela = 7 din ke andar, hara = theek hai, aasmaani = expiry likhi hi nahi.
export const customerStatusColors: Record<CustomerExpiryStatus, { bg: string; border: string; label: string }> = {
  "expired-or-soon": { bg: "#ef4444", border: "#b91c1c", label: "Expiry nikal gayi / 3 din ke andar" },
  soon: { bg: "#eab308", border: "#a16207", label: "Expiry 7 din ke andar" },
  ok: { bg: "#22c55e", border: "#15803d", label: "Expiry theek hai" },
  none: { bg: "#38bdf8", border: "#0369a1", label: "Expiry likhi nahi" },
};

export function formatCustomerExpiry(expiryDate: string | null): string {
  if (!expiryDate) return "Expiry likhi nahi";
  const daysLeft = customerExpiryDaysLeft(expiryDate);
  const dateText = new Date(`${expiryDate}T00:00:00`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (daysLeft === null) return dateText;
  if (daysLeft < 0) return `${dateText} (${Math.abs(daysLeft)} din pehle nikal gayi)`;
  if (daysLeft === 0) return `${dateText} (aaj hi expiry hai)`;
  return `${dateText} (${daysLeft} din bache)`;
}
