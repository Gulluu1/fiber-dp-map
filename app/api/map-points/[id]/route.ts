import { NextRequest, NextResponse } from "next/server";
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

// Edit Owner + Engineer dono; Delete sirf Owner (API par bhi pakka).
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner" && role !== "engineer") {
    return NextResponse.json(
      { error: "Forbidden: Login karke hi badlav hoga" },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.kind === "pole" || body.kind === "joint") updates.kind = body.kind;
    if (typeof body.name === "string") updates.name = body.name.trim() ? body.name.trim().slice(0, 100) : null;
    if (typeof body.note === "string") updates.note = body.note.trim() ? body.note.trim().slice(0, 500) : null;
    if ("core_no" in body) {
      const coreNo = body.core_no == null || body.core_no === "" ? null : Number(body.core_no);
      if (coreNo != null && (!Number.isInteger(coreNo) || coreNo < 1 || coreNo > 288)) {
        return NextResponse.json({ error: "Core number 1 se 288 ke beech do." }, { status: 400 });
      }
      updates.core_no = coreNo;
    }
    if ("core_colour" in body) {
      const coreColour = body.core_colour == null || body.core_colour === "" ? null : body.core_colour;
      if (coreColour != null && !isCoreColour(coreColour)) {
        return NextResponse.json({ error: "Core colour TIA-598 ke 12 rangon mein se chuno." }, { status: 400 });
      }
      updates.core_colour = coreColour;
    }

    const supabase = getSupabaseAdmin();
    let { data, error } = await supabase
      .from("map_points")
      .update(updates)
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error && (error.message || "").toLowerCase().includes("core_") && updates.core_no == null && updates.core_colour == null) {
      const { core_no: _coreNo, core_colour: _coreColour, ...rest } = updates;
      const retry = await supabase
        .from("map_points")
        .update(rest)
        .eq("id", id)
        .select("*")
        .maybeSingle();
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
    if (!data) {
      return NextResponse.json({ error: "Pole/Joint nahi mila." }, { status: 404 });
    }

    await logActivity(supabase, role, "badla", data.kind === "pole" ? "Pole" : "Joint", mapPointLabel(data));
    return NextResponse.json({ point: data });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner") {
    return NextResponse.json(
      { error: "Forbidden: Pole/Joint hatana sirf Owner kar sakta hai" },
      { status: 403 }
    );
  }

  const { id } = await params;
  const supabase = getSupabaseAdmin();

  const { data: existing } = await supabase
    .from("map_points")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  const { error } = await supabase.from("map_points").delete().eq("id", id);
  if (error) {
    if (isTableMissing(error)) {
      return NextResponse.json(
        { error: MAP_POINTS_TABLE_MISSING_MESSAGE, code: "MAP_POINTS_TABLE_MISSING" },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!existing) {
    return NextResponse.json({ error: "Pole/Joint nahi mila." }, { status: 404 });
  }

  await logActivity(supabase, role, "hataya", existing.kind === "pole" ? "Pole" : "Joint", mapPointLabel(existing));
  return NextResponse.json({ success: true });
}
