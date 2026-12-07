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

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calculateRouteLength(coordinates: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < coordinates.length; i++) {
    const [lon1, lat1] = coordinates[i - 1];
    const [lon2, lat2] = coordinates[i];
    total += haversineDistance(lat1, lon1, lat2, lon2);
  }
  return Math.round(total);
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
    const { coordinates, cable_id } = body;

    if (!coordinates || !Array.isArray(coordinates) || coordinates.length < 2) {
      return NextResponse.json({ error: "coordinates array required (min 2 points)" }, { status: 400 });
    }

    for (const coord of coordinates) {
      if (!Array.isArray(coord) || coord.length !== 2) {
        return NextResponse.json({ error: "Each coordinate must be [lng, lat]" }, { status: 400 });
      }
      const [lng, lat] = coord;
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return NextResponse.json({ error: "Invalid coordinate values" }, { status: 400 });
      }
    }

    const supabase = getSupabaseAdmin();

    // Get current route to check franchise
    const { data: currentRoute, error: routeError } = await supabase
      .from("cable_routes")
      .select("franchise")
      .eq("id", id)
      .single();

    if (routeError || !currentRoute) {
      return NextResponse.json({ error: "Route not found" }, { status: 404 });
    }

    const updateData: any = {
      route_geometry: { type: "LineString", coordinates },
      length_meters: calculateRouteLength(coordinates as [number, number][]),
    };

    if (cable_id) {
      // Verify cable exists and matches route franchise
      const { data: cable, error: cableError } = await supabase
        .from("cables")
        .select("id")
        .eq("id", cable_id)
        .eq("franchise", currentRoute.franchise)
        .single();

      if (cableError || !cable) {
        return NextResponse.json({ error: "Cable not found or franchise mismatch" }, { status: 404 });
      }
      updateData.cable_id = cable_id;
    }

    const { data, error } = await supabase
      .from("cable_routes")
      .update(updateData)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Route not found" }, { status: 404 });
    }

    return NextResponse.json({ route: data });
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
  const { error } = await supabase
    .from("cable_routes")
    .delete()
    .eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}