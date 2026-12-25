import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { getSupabaseAdmin, logActivity } from "@/lib/activity-server";
import { isCoreColour, MAP_POINTS_TABLE_MISSING_MESSAGE, mapPointLabel } from "@/lib/map-point";

function isTableMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const message = (error.message || "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    message.includes("map_points") ||
    message.includes("does not exist") ||
    message.includes("could not find the table")
  );
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request, ["owner", "engineer"]);
  if (auth instanceof NextResponse) return auth;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("map_points")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    // SQL na chala ho to app toote nahi — Pole/Joint hissa khaali dikhe.
    if (isTableMissing(error)) {
      return NextResponse.json({ points: [], tableMissing: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ points: data || [], tableMissing: false });
}

export async function POST(request: NextRequest) {
  // Owner aur Engineer dono Pole/Joint dal sakte hain.
  const auth = await requireSession(request, ["owner", "engineer"]);
  if (auth instanceof NextResponse) return auth;
  const role = auth.role;

  try {
    const body = await request.json();
    const kind = body.kind === "joint" ? "joint" : body.kind === "pole" ? "pole" : null;
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    if (!kind) {
      return NextResponse.json({ error: "Pole ya Joint chuno." }, { status: 400 });
    }
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
        !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return NextResponse.json({ error: "Jagah sahi nahi hai." }, { status: 400 });
    }

    const coreNo = body.core_no == null || body.core_no === "" ? null : Number(body.core_no);
    if (coreNo != null && (!Number.isInteger(coreNo) || coreNo < 1 || coreNo > 288)) {
      return NextResponse.json({ error: "Core number 1 se 288 ke beech do." }, { status: 400 });
    }
    const coreColour = body.core_colour == null || body.core_colour === "" ? null : body.core_colour;
    if (coreColour != null && !isCoreColour(coreColour)) {
      return NextResponse.json({ error: "Core colour TIA-598 ke 12 rangon mein se chuno." }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    let { data, error } = await supabase
      .from("map_points")
      .insert({
        kind,
        name: typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 100) : null,
        note: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null,
        core_no: coreNo,
        core_colour: coreColour,
        latitude,
        longitude,
      })
      .select("*")
      .single();

    // Core wala SQL na chala ho aur core diya bhi na ho to point bina core ke save ho jaye.
    if (error && (error.message || "").toLowerCase().includes("core_") && coreNo == null && coreColour == null) {
      const retry = await supabase
        .from("map_points")
        .insert({
          kind,
          name: typeof body.name === "string" && body.name.trim() ? body.name.trim().slice(0, 100) : null,
          note: typeof body.note === "string" && body.note.trim() ? body.note.trim().slice(0, 500) : null,
          latitude,
          longitude,
        })
        .select("*")
        .single();
      data = retry.data;
      error = retry.error;
    }

    if (error) {
      if (isTableMissing(error) || (error.message || "").toLowerCase().includes("core_")) {
        return NextResponse.json(
          { error: MAP_POINTS_TABLE_MISSING_MESSAGE, code: "MAP_POINTS_TABLE_MISSING" },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logActivity(supabase, role, "joda", kind === "pole" ? "Pole" : "Joint", mapPointLabel(data));
    return NextResponse.json({ point: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
