// Ek hi jagah ek jaise duplicate cable route pehchanna.
// Duplicate = same source, same target, aur bilkul wahi geometry
// (coordinates seedhe ya ulte kram mein). Alag asli line kabhi duplicate nahi mani jati.

export interface RouteLike {
  id: string;
  source_type: string;
  source_id: string;
  target_type: string;
  target_id: string;
  route_geometry?: { coordinates?: unknown } | null;
}

function normalizeCoordinates(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const points: string[] = [];
  for (const coord of value) {
    if (!Array.isArray(coord) || coord.length !== 2) return null;
    const [lng, lat] = coord;
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    points.push(`${Number(lng).toFixed(6)},${Number(lat).toFixed(6)}`);
  }
  return points;
}

export function sameRouteGeometry(a: unknown, b: unknown): boolean {
  const left = normalizeCoordinates(a);
  const right = normalizeCoordinates(b);
  if (!left || !right || left.length !== right.length) return false;
  const forward = left.every((point, index) => point === right[index]);
  if (forward) return true;
  const reversed = [...right].reverse();
  return left.every((point, index) => point === reversed[index]);
}

export function isExactDuplicateRoute(route: RouteLike, other: RouteLike): boolean {
  return (
    route.source_type === other.source_type &&
    route.source_id === other.source_id &&
    route.target_type === other.target_type &&
    route.target_id === other.target_id &&
    sameRouteGeometry(route.route_geometry?.coordinates, other.route_geometry?.coordinates)
  );
}

// Database se usi source/target wale route laakar exact duplicate chhanto.
export async function findExactDuplicateRoutes(
  supabase: any,
  route: RouteLike
): Promise<RouteLike[]> {
  const { data, error } = await supabase
    .from("cable_routes")
    .select("id, source_type, source_id, target_type, target_id, route_geometry")
    .eq("source_type", route.source_type)
    .eq("source_id", route.source_id)
    .eq("target_type", route.target_type)
    .eq("target_id", route.target_id);
  if (error || !data) return [route];
  const duplicates = (data as RouteLike[]).filter((other) =>
    isExactDuplicateRoute(route, other)
  );
  return duplicates.length > 0 ? duplicates : [route];
}

// Route ke saath uske exact duplicate bhi hatao, taaki delete ke baad
// wahi line neeche wali copy se phir na dikhe.
export async function deleteRouteWithDuplicates(
  supabase: any,
  route: RouteLike
): Promise<{ deletedIds: string[]; error: string | null }> {
  const duplicates = await findExactDuplicateRoutes(supabase, route);
  const ids = duplicates.map((item) => item.id);
  const { data, error } = await supabase
    .from("cable_routes")
    .delete()
    .in("id", ids)
    .select("id");
  if (error) return { deletedIds: [], error: error.message };
  return { deletedIds: (data || []).map((row: { id: string }) => row.id), error: null };
}

// Edit/Extend save ke baad purani geometry wale duplicate hatao,
// sirf edit hui line bache — warna purani copy map par waisi hi dikhti rahegi.
export async function deleteStaleDuplicatesAfterEdit(
  supabase: any,
  originalRoute: RouteLike
): Promise<string[]> {
  const duplicates = await findExactDuplicateRoutes(supabase, originalRoute);
  const staleIds = duplicates
    .map((item) => item.id)
    .filter((id) => id !== originalRoute.id);
  if (staleIds.length === 0) return [];
  const { data, error } = await supabase
    .from("cable_routes")
    .delete()
    .in("id", staleIds)
    .select("id");
  if (error) return [];
  return (data || []).map((row: { id: string }) => row.id);
}

// Cable franchise check: maujooda cable hamesha chalegi. Nayi cable route ki
// franchise, ya source/target (Tower RADINET + DP GTPL jaisi mili-juli line)
// mein se kisi ek ki franchise se match kare to chalegi.
export async function cableAllowedForRoute(
  supabase: any,
  route: RouteLike & { franchise?: string; cable_id?: string },
  cable: { id: string; franchise?: string }
): Promise<boolean> {
  if (cable.id === route.cable_id) return true;
  if (cable.franchise && cable.franchise === route.franchise) return true;
  const franchises = new Set<string>();
  if (route.source_type === "tower") {
    const { data } = await supabase
      .from("tower_points")
      .select("franchise")
      .eq("id", route.source_id)
      .single();
    if (data?.franchise) franchises.add(data.franchise);
  } else {
    const { data } = await supabase
      .from("dps")
      .select("franchise")
      .eq("id", route.source_id)
      .single();
    if (data?.franchise) franchises.add(data.franchise);
  }
  const { data: target } = await supabase
    .from("dps")
    .select("franchise")
    .eq("id", route.target_id)
    .single();
  if (target?.franchise) franchises.add(target.franchise);
  return !!cable.franchise && franchises.has(cable.franchise);
}
