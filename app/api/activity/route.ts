import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { getSupabaseAdmin, isActivityTableMissing } from "@/lib/activity-server";

// Badlav record sirf Owner ko dikhta hai, Engineer ko nahi.
export async function GET(request: NextRequest) {
  const auth = await requireSession(request, ["owner"]);
  if (auth instanceof NextResponse) return auth;
  const role = auth.role;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("activity_log")
    .select("id, role, action, entity, label, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    if (isActivityTableMissing(error)) {
      return NextResponse.json({ entries: [], tableMissing: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ entries: data || [], tableMissing: false });
}
