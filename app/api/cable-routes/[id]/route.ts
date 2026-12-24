import { NextRequest, NextResponse } from "next/server";
import { logActivity } from "@/lib/activity-server";
import { createClient } from "@supabase/supabase-js";
import {
  cableAllowedForRoute,
  deleteRouteWithDuplicates,
  deleteStaleDuplicatesAfterEdit,
} from "@/lib/cable-route-duplicates";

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
    const { coordinates, cable_id, core_number } = body;

    if (!coordinates || !Array.isArray(coordinates) || coordinates.length < 2) {
      return NextResponse.json({ error: "coordinates array required (min 2 points)" }, { status: 400 });
    }

    for (const coord of coordinates) {
      if (!Array.isArray(coord) || coord.length !== 2) {
        return NextResponse.json({ error: "Each coordinate must be [lng, lat]" }, { status: 400 });
      }
      const [lng, lat] = coord;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return NextResponse.json({ error: "Invalid coordinate values" }, { status: 400 });
      }
    }

    const supabase = getSupabaseAdmin();

    // Get current route to check franchise
    const { data: currentRoute, error: routeError } = await supabase
      .from("cable_routes")
      .select("*")
      .eq("id", id)
      .single();

    if (routeError || !currentRoute) {
      return NextResponse.json({ error: "Route not found" }, { status: 404 });
    }

    const nextCableId = cable_id || currentRoute.cable_id;
    const { data: cable, error: cableError } = await supabase
      .from("cables")
      .select("id, core_count, franchise")
      .eq("id", nextCableId)
      .single();

    if (cableError || !cable) {
      return NextResponse.json({ error: "Cable nahi mili. Cable dobara chuno." }, { status: 404 });
    }
    // Tower RADINET + DP GTPL jaisi mili-juli line par maujooda cable
    // franchise check mein atakti thi, isliye extend/save nahi hota tha.
    if (!(await cableAllowedForRoute(supabase, currentRoute, cable))) {
      return NextResponse.json(
        { error: "Ye cable is line ki franchise se match nahi karti. Dusri cable chuno." },
        { status: 400 }
      );
    }

    const routeCoreNumber =
      core_number === undefined
        ? currentRoute.route_geometry?.core_number ?? 1
        : Number(core_number);
    if (!Number.isInteger(routeCoreNumber) || routeCoreNumber < 1 || routeCoreNumber > cable.core_count) {
      return NextResponse.json(
        { error: `Core number must be between 1 and ${cable.core_count}` },
        { status: 400 }
      );
    }

    const updateData: any = {
      route_geometry: {
        type: "LineString",
        coordinates,
        core_number: routeCoreNumber,
      },
      length_meters: calculateRouteLength(coordinates as [number, number][]),
    };
    if (cable_id) updateData.cable_id = cable_id;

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

    // Purani geometry wale exact duplicate hatao, warna purani copy
    // map par waisi hi dikhti rahegi aur extend hua nahi lagega.
    const deletedDuplicateIds = await deleteStaleDuplicatesAfterEdit(supabase, currentRoute);

    await logActivity(supabase, request.headers.get("x-user-role"), "badla", "Cable line", `${data.length_meters} m wali line`);
    return NextResponse.json({
      route: { ...data, core_number: data.route_geometry?.core_number ?? routeCoreNumber },
      deleted_duplicate_ids: deletedDuplicateIds,
    });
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
  const { data: route, error: routeError } = await supabase
    .from("cable_routes")
    .select("id, source_type, source_id, target_type, target_id, route_geometry")
    .eq("id", id)
    .single();
  if (routeError || !route) {
    return NextResponse.json({ error: "Route not found" }, { status: 404 });
  }

  // Ek jaise duplicate route bhi saath hatao, warna delete ke baad
  // neeche wali copy se wahi line phir dikhti rahegi.
  const { deletedIds, error } = await deleteRouteWithDuplicates(supabase, route);
  if (error) {
    return NextResponse.json({ error }, { status: 500 });
  }
  if (deletedIds.length === 0) {
    return NextResponse.json({ error: "Route not found" }, { status: 404 });
  }

  await logActivity(supabase, request.headers.get("x-user-role"), "hataya", "Cable line", "Cable line");
  return NextResponse.json({
    success: true,
    deleted_route_count: deletedIds.length,
    deleted_route_ids: deletedIds,
  });
}