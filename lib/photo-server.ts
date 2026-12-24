// DP/Tower photo ke liye server wala saajha hissa (sirf server par chalta hai).
// Photo private bucket mein rehti hai; link login wale ko hi signed URL se milta hai.

export const PHOTO_BUCKET = "dp-photos";

export const PHOTO_SQL_MESSAGE =
  "Photo wala SQL abhi chala nahi hai. Pehle Supabase SQL Editor mein photo wala SQL chalao, phir photo dalegi.";

export type PhotoKind = "dp" | "tower";

export function photoTable(kind: PhotoKind): string {
  return kind === "dp" ? "dps" : "tower_points";
}

// Bucket ya photo_path column na bana ho to pehchano, taaki app toote nahi
// aur saaf message aaye ki pehle SQL chalao.
export function isPhotoSetupMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42703" || error.code === "PGRST204") return true;
  const message = (error.message || "").toLowerCase();
  return (
    message.includes("photo_path") ||
    message.includes("bucket not found") ||
    message.includes("bucket") && message.includes("not found")
  );
}
