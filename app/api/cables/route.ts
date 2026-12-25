import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { logActivity } from "@/lib/activity-server";
import { createClient } from "@supabase/supabase-js";

const CORE_SIZE_OPTIONS = [1, 2, 4, 6, 12, 24, 48, 96, 120, 144, 200, 288];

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
    .from("cables")
    .select(`
      *,
      cores:cores(id, core_no, colour, is_main_line)
    `)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ cables: data, coreSizeOptions: CORE_SIZE_OPTIONS });
}

export async function POST(request: NextRequest) {
  const auth = await requireSession(request, ["owner"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = await request.json();
    const { franchise, name, core_count } = body;

    if (!franchise || !name || !core_count) {
      return NextResponse.json(
        { error: "franchise, name, and core_count are required" },
        { status: 400 }
      );
    }

    if (!["GTPL", "RADINET"].includes(franchise)) {
      return NextResponse.json({ error: "Invalid franchise" }, { status: 400 });
    }

    if (core_count < 1 || core_count > 288) {
      return NextResponse.json(
        { error: "Core count must be between 1 and 288" },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("cables")
      .insert({ franchise, name: name.trim(), core_count })
      .select(`
        *,
        cores:cores(id, core_no, colour, is_main_line)
      `)
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logActivity(supabase, auth.role, "joda", "Cable", data.name);
    return NextResponse.json({ cable: data }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }
}