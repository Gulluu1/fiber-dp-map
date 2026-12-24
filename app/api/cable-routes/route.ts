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

function checkViewerRole(request: NextRequest) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner" && role !== "engineer") {
    return NextResponse.json(
      { error: "Forbidden: Only Owner or Engineer can view this" },
      { status: 403 }
    );
  }
  return null;
}

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000; // Earth radius in meters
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

export async function GET(request: NextRequest) {
  const authError = checkViewerRole(request);
  if (authError) return authError;

  const supabase = getSupabaseAdmin();
  const { searchParams } = new URL(request.url);
  const franchise = searchParams.get("franchise");
  const cableId = searchParams.get("cable_id");

  let query = supabase
    .from("cable_routes")
    .select("*")
    .order("created_at", { ascending: true });

  if (franchise && (franchise === "GTPL" || franchise === "RADINET")) {
    query = query.eq("franchise", franchise);
  }
  if (cableId) {
    query = query.eq("cable_id", cableId);
  }

  const { data, error } = await query;

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    routes: (data || []).map((route: any) => ({
      ...route,
      core_number: route.route_geometry?.core_number ?? null,
    })),
  });
}

export async function POST(request: NextRequest) {
  const authError = checkOwnerRole(request);
  if (authError) return authError;

  try {
    const body = await request.json();
    const { franchise, cable_id, source_type, source_id, target_type, target_id, coordinates, core_number } = body;

    if (!franchise || !cable_id || !source_type || !source_id || !target_type || !target_id || !coordinates) {
      return NextResponse.json(
        { error: "franchise, cable_id, source_type, source_id, target_type, target_id, coordinates are required" },
        { status: 400 }
      );
    }

    if (!["GTPL", "RADINET"].includes(franchise)) {
      return NextResponse.json({ error: "franchise must be GTPL or RADINET" }, { status: 400 });
    }
    if (!["tower", "dp"].includes(source_type)) {
      return NextResponse.json({ error: "source_type must be tower or dp" }, { status: 400 });
    }
    if (target_type !== "dp") {
      return NextResponse.json({ error: "target_type must be dp" }, { status: 400 });
    }
    if (!Array.isArray(coordinates) || coordinates.length < 2) {
      return NextResponse.json({ error: "coordinates must be array of at least 2 [lng, lat] pairs" }, { status: 400 });
    }

    // Validate coordinates
    for (const coord of coordinates) {
      if (!Array.isArray(coord) || coord.length !== 2) {
        return NextResponse.json({ error: "Each coordinate must be [lng, lat]" }, { status: 400 });
      }
      const [lng, lat] = coord;
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
        return NextResponse.json({ error: "Invalid coordinate values" }, { status: 400 });
      }
    }

    // Verify cable exists and matches franchise
    const supabase = getSupabaseAdmin();
    const { data: cable, error: cableError } = await supabase
      .from("cables")
      .select("id, core_count")
      .eq("id", cable_id)
      .eq("franchise", franchise)
      .single();

    if (cableError || !cable) {
      return NextResponse.json({ error: "Cable not found or franchise mismatch" }, { status: 404 });
    }

    const routeCoreNumber = core_number === undefined ? 1 : Number(core_number);
    if (!Number.isInteger(routeCoreNumber) || routeCoreNumber < 1 || routeCoreNumber > cable.core_count) {
      return NextResponse.json(
        { error: `Core number must be between 1 and ${cable.core_count}` },
        { status: 400 }
      );
    }

    // Verify source exists
    if (source_type === "tower") {
      const { data: tower } = await supabase
        .from("tower_points")
        .select("id")
        .eq("id", source_id)
        .single();
      if (!tower) {
        return NextResponse.json({ error: "Source tower not found" }, { status: 404 });
      }
    } else {
      const { data: dp } = await supabase
        .from("dps")
        .select("id")
        .eq("id", source_id)
        .eq("franchise", franchise)
        .single();
      if (!dp) {
        return NextResponse.json({ error: "Source DP not found" }, { status: 404 });
      }
    }

    // Verify target DP exists
    const { data: targetDp } = await supabase
      .from("dps")
      .select("id")
      .eq("id", target_id)
      .eq("franchise", franchise)
      .single();
    if (!targetDp) {
      return NextResponse.json({ error: "Target DP not found" }, { status: 404 });
    }

    const length_meters = calculateRouteLength(coordinates as [number, number][]);

    const routeGeometry = {
      type: "LineString",
      coordinates,
      core_number: routeCoreNumber,
    };

    const { data, error } = await supabase
      .from("cable_routes")
      .insert({
        franchise,
        cable_id,
        source_type,
        source_id,
        target_type,
        target_id,
        route_geometry: routeGeometry,
        length_meters
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logActivity(supabase, request.headers.get("x-user-role"), "joda", "Cable line", `${data.length_meters} m wali line`);
    return NextResponse.json(
      { route: { ...data, core_number: data.route_geometry?.core_number ?? routeCoreNumber } },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function PUT(request: NextRequest) {
  const authError = checkOwnerRole(request);
  if (authError) return authError;

  try {
    const body = await request.json();
    const { id, target_id, coordinates, cable_id, core_number } = body;

    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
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

    if (coordinates !== undefined) {
      if (!Array.isArray(coordinates) || coordinates.length < 2) {
        return NextResponse.json({ error: "coordinates must be array of at least 2 [lng, lat] pairs" }, { status: 400 });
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

    const updateData: any = {};
    if (target_id) updateData.target_id = target_id;
    if (coordinates || core_number !== undefined) {
      updateData.route_geometry = {
        type: "LineString",
        coordinates: coordinates || currentRoute.route_geometry.coordinates,
        core_number: routeCoreNumber,
      };
    }
    if (coordinates) {
      updateData.length_meters = calculateRouteLength(coordinates as [number, number][]);
    }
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
  } catch (err) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }
}