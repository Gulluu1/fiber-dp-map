// Saved cable line ke meter label ke liye pure helpers.
// Ek physical line par sirf ek label: exact duplicate / ulti geometry wali
// copy ke liye bhi wahi ek representative label banta hai, aur label hamesha
// line ki kul lambai ke geometric centre par rehta hai (endpoint par nahi).

export interface RouteLabelLike {
  id: string;
  sourceId: string;
  targetId: string;
  coordinates: [number, number][];
}

function normalizedGeometryKey(coordinates: [number, number][]): string | null {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const points: string[] = [];
  for (const coord of coordinates) {
    if (!Array.isArray(coord) || coord.length !== 2) return null;
    const [lng, lat] = coord;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    points.push(`${Number(lng).toFixed(6)},${Number(lat).toFixed(6)}`);
  }
  const forward = points.join(";");
  const reverse = [...points].reverse().join(";");
  return forward < reverse ? forward : reverse;
}

export function routeLabelGroupKey(route: RouteLabelLike): string {
  const endpoints = [route.sourceId, route.targetId].sort().join("|");
  const geometry = normalizedGeometryKey(route.coordinates);
  // Geometry kharab ho to route ko apna alag group do, label gayab na ho.
  return geometry ? `${endpoints}|${geometry}` : `route:${route.id}`;
}

/**
 * Har duplicate group ke liye ek stable representative route id chuno.
 * Route order badalne par bhi wahi label bacha rahe, isliye sabse chhoti id.
 */
export function routeLabelRepresentativeIds(routes: RouteLabelLike[]): Set<string> {
  const representativeByGroup = new Map<string, string>();
  for (const route of routes) {
    const key = routeLabelGroupKey(route);
    const current = representativeByGroup.get(key);
    if (!current || route.id < current) {
      representativeByGroup.set(key, route.id);
    }
  }
  return new Set(representativeByGroup.values());
}

function segmentLengthMeters(a: [number, number], b: [number, number]): number {
  const earthRadius = 6371000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRadians(b[1] - a[1]);
  const dLng = toRadians(b[0] - a[0]);
  const lat1 = toRadians(a[1]);
  const lat2 = toRadians(b[1]);
  const haversine =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * earthRadius * Math.asin(Math.min(1, Math.sqrt(haversine)));
}

/**
 * Coordinates [lng, lat] mein hain; Leaflet ke liye [lat, lng] centre do.
 * Centre kul lambai ka aadha hai — 2-point line par bhi beech mein aayega,
 * DP/Tower endpoint par nahi.
 */
export function routeCentreLatLng(
  coordinates: [number, number][]
): [number, number] | null {
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;

  const segmentLengths: number[] = [];
  let totalLength = 0;
  for (let index = 0; index < coordinates.length - 1; index += 1) {
    const length = segmentLengthMeters(coordinates[index], coordinates[index + 1]);
    segmentLengths.push(length);
    totalLength += length;
  }

  if (!Number.isFinite(totalLength) || totalLength <= 0) {
    const [lng, lat] = coordinates[0];
    return Number.isFinite(lat) && Number.isFinite(lng) ? [lat, lng] : null;
  }

  let remaining = totalLength / 2;
  for (let index = 0; index < segmentLengths.length; index += 1) {
    const segmentLength = segmentLengths[index];
    if (remaining <= segmentLength || index === segmentLengths.length - 1) {
      const ratio = segmentLength > 0 ? Math.min(1, Math.max(0, remaining / segmentLength)) : 0;
      const [startLng, startLat] = coordinates[index];
      const [endLng, endLat] = coordinates[index + 1];
      return [
        startLat + (endLat - startLat) * ratio,
        startLng + (endLng - startLng) * ratio,
      ];
    }
    remaining -= segmentLength;
  }

  const [lng, lat] = coordinates[coordinates.length - 1];
  return [lat, lng];
}
