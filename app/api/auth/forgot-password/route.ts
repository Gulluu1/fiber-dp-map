import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  try {
    const { role, username, phone_number, new_password } = await request.json();

    if (!role || !username || !phone_number || !new_password) {
      return NextResponse.json(
        { error: "Role, username, phone number, and new password are required" },
        { status: 400 }
      );
    }

    if (role !== "owner" && role !== "engineer") {
      return NextResponse.json(
        { error: "Invalid role" },
        { status: 400 }
      );
    }

    if (new_password.length < 6) {
      return NextResponse.json(
        { error: "Password must be at least 6 characters" },
        { status: 400 }
      );
    }

    const supabase = await createClient();

    // Look up user by username and role
    const { data: user, error } = await supabase
      .from("users")
      .select("id, phone_number")
      .eq("username", username)
      .eq("role", role)
      .single();

    if (error || !user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404 }
      );
    }

    // Verify phone number matches
    if (user.phone_number !== phone_number) {
      return NextResponse.json(
        { error: "Number galat hai" },
        { status: 401 }
      );
    }

    // Hash new password using crypt
    const { data: hashedPassword, error: hashError } = await supabase.rpc(
      "hash_password",
      { password: new_password }
    );

    if (hashError || !hashedPassword) {
      return NextResponse.json(
        { error: "Failed to hash password" },
        { status: 500 }
      );
    }

    // Update password
    const { error: updateError } = await supabase
      .from("users")
      .update({ password_hash: hashedPassword })
      .eq("id", user.id);

    if (updateError) {
      return NextResponse.json(
        { error: "Failed to update password" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, message: "Password updated successfully" });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json(
      { error: "Password reset failed" },
      { status: 500 }
    );
  }
}