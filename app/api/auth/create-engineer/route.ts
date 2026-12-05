import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    if (!serviceRoleKey) {
      return NextResponse.json(
        { error: "Service role key not configured" },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false }
    });

    // Hash password using the database function
    const { data: hashedPassword, error: hashError } = await supabase.rpc(
      "hash_password",
      { password: "Engineer@123" }
    );

    if (hashError || !hashedPassword) {
      return NextResponse.json(
        { error: "Failed to hash password", details: hashError },
        { status: 500 }
      );
    }

    // Check if engineer user already exists
    const { data: existing } = await supabase
      .from("users")
      .select("id")
      .eq("username", "Balajitelecom")
      .eq("role", "engineer")
      .single();

    if (existing) {
      return NextResponse.json(
        { error: "Engineer user already exists" },
        { status: 400 }
      );
    }

    // Insert engineer user
    const { data, error } = await supabase
      .from("users")
      .insert({
        username: "Balajitelecom",
        role: "engineer",
        phone_number: "9999999999",
        password_hash: hashedPassword
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: "Failed to create engineer user", details: error },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, user: data });
  } catch (err) {
    console.error("Create engineer error:", err);
    return NextResponse.json(
      { error: "Failed to create engineer user" },
      { status: 500 }
    );
  }
}