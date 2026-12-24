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

export async function GET(request: NextRequest) {
  const supabase = getSupabaseAdmin();
  const { searchParams } = new URL(request.url);
  const franchise = searchParams.get("franchise");

  let query = supabase
    .from("tower_points")
    .select("*")
    .order("created_at", { ascending: true });

  if (franchise && (franchise === "GTPL" || franchise === "RADINET")) {
    query = query.eq("franchise", franchise);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ towers: data });
}

export async function POST(request: NextRequest) {
  const authError = checkOwnerRole(request);
  if (authError) return authError;

  try {
    const body = await request.json();
    const { franchise, name, latitude, longitude, description } = body;

    if (!franchise || !name || latitude === undefined || longitude === undefined) {
      return NextResponse.json(
        { error: "franchise, name, latitude, longitude are required" },
        { status: 400 }
      );
    }

    if (!["GTPL", "RADINET"].includes(franchise)) {
      return NextResponse.json(
        { error: "franchise must be GTPL or RADINET" },
        { status: 400 }
      );
    }

    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return NextResponse.json(
        { error: "Invalid coordinates" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("tower_points")
      .insert({ franchise, name: name.trim(), latitude, longitude, description: description?.trim() || null })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logActivity(supabase, request.headers.get("x-user-role"), "joda", "Tower", data.name);
    return NextResponse.json({ tower: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  const authError = checkOwnerRole(request);
  if (authError) return authError;

  try {
    const body = await request.json();
    const { id, franchise, name, description } = body;

    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    if (franchise && !["GTPL", "RADINET"].includes(franchise)) {
      return NextResponse.json(
        { error: "franchise must be GTPL or RADINET" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const updateData: any = {};
    if (franchise) updateData.franchise = franchise;
    if (name) updateData.name = name.trim();
    if (description !== undefined) updateData.description = description?.trim() || null;

    const { data, error } = await supabase
      .from("tower_points")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Tower not found" }, { status: 404 });
    }

    await logActivity(supabase, request.headers.get("x-user-role"), "badla", "Tower", data.name);
    return NextResponse.json({ tower: data });
  } catch (err) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const authError = checkOwnerRole(request);
  if (authError) return authError;

  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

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

    await logActivity(supabase, request.headers.get("x-user-role"), "hataya", "Tower", "Tower");
    return NextResponse.json({
      success: true,
      deleted_route_count: deletedRoutes?.length || 0,
    });
  } catch (err) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}