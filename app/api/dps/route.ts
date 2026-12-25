import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { createClient } from "@supabase/supabase-js";
import { logActivity } from "@/lib/activity-server";

function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false }
  });
}

export async function GET(request: NextRequest) {
  const auth = await requireSession(request, ["owner", "engineer"]);
  if (auth instanceof NextResponse) return auth;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("dps")
    .select(`
      *,
      cable:cables(id, franchise, name, core_count),
      outputs:dp_outputs(id, output_no, colour, power_dbm)
    `)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ dps: data });
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request, ["owner"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json();
    const { dp_number, franchise, cable_id, input_core_no, power_dbm, latitude, longitude } = body;

    // Validate required fields
    if (!dp_number || !franchise || !cable_id || input_core_no === undefined || power_dbm === undefined) {
      return NextResponse.json(
        { error: "dp_number, franchise, cable_id, input_core_no, and power_dbm are required" },
        { status: 400 }
      );
    }

    if (!["GTPL", "RADINET"].includes(franchise)) {
      return NextResponse.json({ error: "Invalid franchise" }, { status: 400 });
    }

    if (latitude === undefined || longitude === undefined) {
      return NextResponse.json({ error: "Latitude and longitude are required" }, { status: 400 });
    }

    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
      return NextResponse.json({ error: "Invalid coordinates" }, { status: 400 });
    }

    const supabase = getSupabaseAdmin();

    // Verify cable exists and franchise matches
    const { data: cable, error: cableError } = await supabase
      .from("cables")
      .select("id, franchise, core_count")
      .eq("id", cable_id)
      .single();

    if (cableError || !cable) {
      return NextResponse.json({ error: "Cable not found" }, { status: 404 });
    }

    if (cable.franchise !== franchise) {
      return NextResponse.json(
        { error: `${franchise} DP cannot be connected to ${cable.franchise} cable` },
        { status: 400 }
      );
    }

    // Verify input core exists and belongs to this cable
    const { data: core, error: coreError } = await supabase
      .from("cores")
      .select("id")
      .eq("cable_id", cable_id)
      .eq("core_no", input_core_no)
      .single();

    if (coreError || !core) {
      return NextResponse.json(
        { error: `Core ${input_core_no} not found in this cable` },
        { status: 400 }
      );
    }

    // Check if DP number already exists
    const { data: existingDp } = await supabase
      .from("dps")
      .select("id")
      .eq("dp_number", dp_number)
      .single();

    if (existingDp) {
      return NextResponse.json({ error: "DP number already exists" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("dps")
      .insert({
        dp_number: dp_number.trim(),
        franchise,
        cable_id,
        input_core_no,
        power_dbm,
        latitude,
        longitude,
      })
      .select(`
        *,
        cable:cables(id, franchise, name, core_count),
        outputs:dp_outputs(id, output_no, colour, power_dbm)
      `)
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logActivity(supabase, auth.role, "joda", "DP", data.dp_number);
    return NextResponse.json({ dp: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }
}