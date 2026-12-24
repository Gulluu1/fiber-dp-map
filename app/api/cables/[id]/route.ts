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
    const { name, core_count } = body;

    if (!name && core_count === undefined) {
      return NextResponse.json(
        { error: "name or core_count is required" },
        { status: 400 }
      );
    }

    if (core_count !== undefined && (core_count < 1 || core_count > 288)) {
      return NextResponse.json(
        { error: "Core count must be between 1 and 288" },
        { status: 400 }
      );
    }

    const updates: Record<string, unknown> = {};
    if (name) updates.name = name.trim();
    if (core_count !== undefined) updates.core_count = core_count;

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("cables")
      .update(updates)
      .eq("id", id)
      .select(`
        *,
        cores:cores(id, core_no, colour, is_main_line)
      `)
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!data) {
      return NextResponse.json({ error: "Cable not found" }, { status: 404 });
    }

    await logActivity(supabase, request.headers.get("x-user-role"), "badla", "Cable", data.name);
    return NextResponse.json({ cable: data });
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
  const { error } = await supabase.from("cables").delete().eq("id", id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await logActivity(supabase, request.headers.get("x-user-role"), "hataya", "Cable", "Cable");
  return NextResponse.json({ success: true });
}