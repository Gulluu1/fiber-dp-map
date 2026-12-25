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

async function checkEditorRole(request: NextRequest) {
  return requireSession(request, ["owner", "engineer"]);
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireSession(request, ["owner", "engineer"]);
  if (auth instanceof NextResponse) return auth;
  const { id } = await params;

  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("dp_outputs")
    .select("*")
    .eq("dp_id", id)
    .order("output_no", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ outputs: data });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Check editor role (owner or engineer)
  const auth = await checkEditorRole(request);
  if (auth instanceof NextResponse) return auth;

  try {
    const { id } = await params;
    const body = await request.json();
    const { output_no, colour, power_dbm } = body;

    if (!output_no || !colour || power_dbm === undefined) {
      return NextResponse.json(
        { error: "output_no, colour, and power_dbm are required" },
        { status: 400 }
      );
    }

    if (output_no < 1) {
      return NextResponse.json(
        { error: "Output number must be at least 1" },
        { status: 400 }
      );
    }

    // Verify DP exists
    const supabase = getSupabaseAdmin();
    const { data: dp, error: dpError } = await supabase
      .from("dps")
      .select("id")
      .eq("id", id)
      .single();

    if (dpError || !dp) {
      return NextResponse.json({ error: "DP not found" }, { status: 404 });
    }

    // Check if output_no already exists for this DP
    const { data: existing } = await supabase
      .from("dp_outputs")
      .select("id")
      .eq("dp_id", id)
      .eq("output_no", output_no)
      .single();

    if (existing) {
      return NextResponse.json(
        { error: `Output ${output_no} already exists for this DP` },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("dp_outputs")
      .insert({ dp_id: id, output_no, colour: colour.trim(), power_dbm })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logActivity(supabase, auth.role, "joda", "DP output", `Output ${data.output_no}`);
    return NextResponse.json({ output: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }
}