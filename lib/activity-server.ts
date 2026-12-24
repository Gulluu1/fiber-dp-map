// Badlav record: kisne (Owner/Engineer) kab kya joda, badla ya hataya.
// Sirf server par chalta hai. Table na bani ho to chup-chaap chhod deta hai —
// asli kaam kabhi is wajah se rukta nahi.

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function getSupabaseAdmin(): SupabaseClient {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
}

export type ActivityAction = "joda" | "badla" | "hataya";

export async function logActivity(
  supabase: SupabaseClient,
  role: string | null | undefined,
  action: ActivityAction,
  entity: string,
  label: string
): Promise<void> {
  try {
    const who = role === "engineer" ? "engineer" : "owner";
    await supabase.from("activity_log").insert({
      role: who,
      action,
      entity,
      label: String(label || entity).slice(0, 200),
    });
  } catch {
    // Record na bane to bhi asli kaam ho gaya hai — app nahi todni.
  }
}

export function isActivityTableMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const message = (error.message || "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    message.includes("activity_log") ||
    message.includes("does not exist") ||
    message.includes("could not find the table")
  );
}
