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

function checkEditorRole(request: NextRequest) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner" && role !== "engineer") {
    return NextResponse.json(
      { error: "Forbidden: Only Owner or Engineer can perform this action" },
      { status: 403 }
    );
  }
  return null;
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
  // Check editor role (owner or engineer)
  const authError = checkEditorRole(request);
  if (authError) return authError;

  try {
    const { id } = await params;
    const body = await request.json();
    const { colour, power_dbm } = body;

    const updates: Record<string, unknown> = {};
    if (colour !== undefined) updates.colour = colour.trim();
    if (power_dbm !== undefined) updates.power_dbm = power_dbm;

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { error: "At least one field to update is required" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("dp_outputs")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Output not found" }, { status: 404 });
    }

    await logActivity(supabase, request.headers.get("x-user-role"), "badla", "DP output", `Output ${data.output_no}`);
    return NextResponse.json({ output: data });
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
  // Check editor role (owner or engineer)
  const authError = checkEditorRole(request);
  if (authError) return authError;

  const { id } = await params;

  const supabase = getSupabaseAdmin();
  const { error } = await supabase.from("dp_outputs").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logActivity(supabase, request.headers.get("x-user-role"), "hataya", "DP output", "DP output");
  return NextResponse.json({ success: true });
}