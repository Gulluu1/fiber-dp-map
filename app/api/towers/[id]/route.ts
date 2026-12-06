import { NextRequest, NextResponse } from "next/server";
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
  const authError = checkOwnerRole(request);
  if (authError) return authError;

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

    return NextResponse.json({ tower: data });
  } catch (err) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const authError = checkOwnerRole(request);
  if (authError) return authError;

  const { id } = await params;

  const supabase = getSupabaseAdmin();

  // Check if any cable routes use this tower
  const { data: routes } = await supabase
    .from("cable_routes")
    .select("id")
    .eq("source_type", "tower")
    .eq("source_id", id)
    .limit(1);

  if (routes && routes.length > 0) {
    return NextResponse.json(
      { error: "Cannot delete tower: cable routes exist. Delete routes first." },
      { status: 400 }
    );
  }

  const { error } = await supabase
    .from("tower_points")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}