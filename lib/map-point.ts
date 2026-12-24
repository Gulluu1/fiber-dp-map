// Pole aur Joint wala point — line ke beech ka nishaan map par.

export interface MapPoint {
  id: string;
  kind: "pole" | "joint";
  name: string | null;
  note: string | null;
  core_no: number | null;
  core_colour: string | null;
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

// TIA-598 ke 12 core rang — number ke hisaab se kram.
export const CORE_COLOURS: Array<{ name: string; hex: string }> = [
  { name: "Blue", hex: "#2563eb" },
  { name: "Orange", hex: "#f97316" },
  { name: "Green", hex: "#16a34a" },
  { name: "Brown", hex: "#92400e" },
  { name: "Slate", hex: "#64748b" },
  { name: "White", hex: "#f8fafc" },
  { name: "Red", hex: "#dc2626" },
  { name: "Black", hex: "#111827" },
  { name: "Yellow", hex: "#eab308" },
  { name: "Violet", hex: "#7c3aed" },
  { name: "Rose", hex: "#f472b6" },
  { name: "Aqua", hex: "#06b6d4" },
];

export function coreColourInfo(colour: string | null | undefined) {
  if (!colour) return null;
  return CORE_COLOURS.find((item) => item.name.toLowerCase() === colour.trim().toLowerCase()) || null;
}

export function isCoreColour(colour: unknown): colour is string {
  return typeof colour === "string" && !!coreColourInfo(colour);
}
