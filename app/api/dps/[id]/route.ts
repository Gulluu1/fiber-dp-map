import { NextRequest, NextResponse } from "next/server";
import { logActivity } from "@/lib/activity-server";
import { createClient } from "@supabase/supabase-js";

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false }
  });
}

function checkOwnerRole(request: NextRequest) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner") {
    return NextResponse.json(
      { error: "Forbidden: Only Owner can perform this action" },
      { status: 403 }
    );
  }
  return null;
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();
    const { power_dbm, latitude, longitude, input_core_no } = body;

    const updates: Record<string, unknown> = {};
    if (power_dbm !== undefined) updates.power_dbm = power_dbm;
    if (latitude !== undefined) updates.latitude = latitude;
    if (longitude !== undefined) updates.longitude = longitude;
    if (input_core_no !== undefined) updates.input_core_no = input_core_no;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "At least one field to update is required" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // If updating input_core_no, verify it exists in the cable
    if (input_core_no !== undefined) {
      const { data: dp } = await supabase.from("dps").select("cable_id").eq("id", id).single();
      if (dp) {
        const { data: core } = await supabase
          .from("cores")
          .select("id")
          .eq("cable_id", dp.cable_id)
          .eq("core_no", input_core_no)
          .single();
        if (!core) {
          return NextResponse.json(
            { error: `Core ${input_core_no} not found in this cable` },
            { status: 400 }
          );
        }
      }
    }

    // Validate coordinates if provided
    if (latitude !== undefined && (latitude < -90 || latitude > 90)) {
      return NextResponse.json({ error: "Invalid latitude" }, { status: 400 });
    }
    if (longitude !== undefined && (longitude < -180 || longitude > 180)) {
      return NextResponse.json({ error: "Invalid longitude" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("dps")
      .update(updates)
      .eq("id", id)
      .select(`
        *,
        cable:cables(id, franchise, name, core_count),
        outputs:dp_outputs(id, output_no, colour, power_dbm)
      `)
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "DP not found" }, { status: 404 });
    }

    await logActivity(supabase, request.headers.get("x-user-role"), "badla", "DP", data.dp_number);
    return NextResponse.json({ dp: data });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Check owner role
  const authError = checkOwnerRole(request);
  if (authError) return authError;

  const { id } = await params;

  const supabase = getSupabaseAdmin();

  const { data: dp, error: dpLookupError } = await supabase
    .from("dps")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (dpLookupError) {
    return NextResponse.json({ error: dpLookupError.message }, { status: 500 });
  }
  if (!dp) {
    return NextResponse.json({ error: "DP not found" }, { status: 404 });
  }

  const { data: deletedSourceRoutes, error: sourceRouteDeleteError } = await supabase
    .from("cable_routes")
    .delete()
    .eq("source_type", "dp")
    .eq("source_id", id)
    .select("id");
  if (sourceRouteDeleteError) {
    return NextResponse.json({ error: sourceRouteDeleteError.message }, { status: 500 });
  }

  const { data: deletedTargetRoutes, error: targetRouteDeleteError } = await supabase
    .from("cable_routes")
    .delete()
    .eq("target_type", "dp")
    .eq("target_id", id)
    .select("id");
  if (targetRouteDeleteError) {
    return NextResponse.json({ error: targetRouteDeleteError.message }, { status: 500 });
  }

  const { data: deletedDp, error } = await supabase
    .from("dps")
    .delete()
    .eq("id", id)
    .select("id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!deletedDp || deletedDp.length === 0) {
    return NextResponse.json({ error: "DP not found" }, { status: 404 });
  }

  await logActivity(supabase, request.headers.get("x-user-role"), "hataya", "DP", "DP");
  return NextResponse.json({
    success: true,
    deleted_route_count:
      (deletedSourceRoutes?.length || 0) + (deletedTargetRoutes?.length || 0),
  });
}