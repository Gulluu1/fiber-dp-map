// Pole aur Joint wala point — line ke beech ka nishaan map par.

export interface MapPoint {
  id: string;
  kind: "pole" | "joint";
  name: string | null;
  note: string | null;
  latitude: number;
  longitude: number;
  created_at: string;
  updated_at: string;
}

export const MAP_POINTS_TABLE_MISSING_MESSAGE =
  "Pole/Joint wali table abhi bani nahi hai. Pehle Supabase SQL Editor mein Pole/Joint wala SQL chalao, phir point dalega.";

export function mapPointLabel(point: Pick<MapPoint, "kind" | "name">): string {
  const fallback = point.kind === "pole" ? "Pole" : "Joint";
  return point.name?.trim() ? point.name.trim() : fallback;
}
