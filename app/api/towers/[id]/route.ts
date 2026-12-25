import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { logActivity } from "@/lib/activity-server";
import { createClient } from "@supabase/supabase-js";

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false }
  });
}

async function checkOwnerRole(request: NextRequest) {
  return requireSession(request, ["owner"]);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await checkOwnerRole(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await params;
    const body = await request.json();
    const { name, latitude, longitude, description } = body;

    const updates: Record<string, unknown> = {};
    if (name !== undefined) updates.name = name.trim();
    if (latitude !== undefined) updates.latitude = latitude;
    if (longitude !== undefined) updates.longitude = longitude;
    if (description !== undefined) updates.description = description?.trim() || null;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    if (latitude !== undefined && (latitude < -90 || latitude > 90)) {
      return NextResponse.json({ error: "Invalid latitude" }, { status: 400 });
    }
    if (longitude !== undefined && (longitude < -180 || longitude > 180)) {
      return NextResponse.json({ error: "Invalid longitude" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("tower_points")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Tower not found" }, { status: 404 });
    }

    await logActivity(supabase, auth.role, "badla", "Tower", data.name);
    return NextResponse.json({ tower: data });
  } catch (err) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await checkOwnerRole(request);
  if (auth instanceof NextResponse) return auth;

  const { id } = await params;

  const supabase = getSupabaseAdmin();

  const { data: tower, error: towerLookupError } = await supabase
    .from("tower_points")
    .select("id")
    .eq("id", id)
    .maybeSingle();
  if (towerLookupError) {
    return NextResponse.json({ error: towerLookupError.message }, { status: 500 });
  }
  if (!tower) {
    return NextResponse.json({ error: "Tower not found" }, { status: 404 });
  }

  const { data: deletedRoutes, error: routeDeleteError } = await supabase
    .from("cable_routes")
    .delete()
    .eq("source_type", "tower")
    .eq("source_id", id)
    .select("id");
  if (routeDeleteError) {
    return NextResponse.json({ error: routeDeleteError.message }, { status: 500 });
  }

  const { data: deletedTower, error } = await supabase
    .from("tower_points")
    .delete()
    .eq("id", id)
    .select("id");

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!deletedTower || deletedTower.length === 0) {
    return NextResponse.json({ error: "Tower not found" }, { status: 404 });
  }

  await logActivity(supabase, auth.role, "hataya", "Tower", "Tower");
  return NextResponse.json({
    success: true,
    deleted_route_count: deletedRoutes?.length || 0,
  });
}