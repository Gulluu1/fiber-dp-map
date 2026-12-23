import { NextRequest, NextResponse } from "next/server";
import { serviceClient } from "@/lib/auth/totp";

// Change Password — sirf Owner.
// Owner apna password badle to current password zaroori.
// Engineer ka badle to sirf naya password (do baar UI mein match hota hai).
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-user-role") !== "owner") {
      return NextResponse.json(
        { error: "Ye kaam sirf Owner kar sakta hai" },
        { status: 403 }
      );
    }
    const { target_role, current_password, new_password } =
      await request.json();

    if (target_role !== "owner" && target_role !== "engineer") {
      return NextResponse.json({ error: "Role chuno" }, { status: 400 });
    }
    if (!new_password || String(new_password).length < 8) {
      return NextResponse.json(
        { error: "Naya password kam se kam 8 akshar ka rakho" },
        { status: 400 }
      );
    }

    const supabase = serviceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Authentication configuration error" },
        { status: 500 }
      );
    }

    const { data: target, error } = await supabase
      .from("users")
      .select("id, password_hash")
      .eq("username", "Balajitelecom")
      .eq("role", target_role)
      .single();
    if (error || !target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    if (target_role === "owner") {
      if (!current_password) {
        return NextResponse.json(
          { error: "Apna current password likho" },
          { status: 400 }
        );
      }
      const { data: match, error: verifyError } = await supabase.rpc(
        "verify_password",
        { password: current_password, stored_hash: target.password_hash }
      );
      if (verifyError || !match) {
        return NextResponse.json(
          { error: "Current password galat hai" },
          { status: 401 }
        );
      }
    }

    const { data: hashed, error: hashError } = await supabase.rpc(
      "hash_password",
      { password: new_password }
    );
    if (hashError || !hashed) {
      return NextResponse.json(
        { error: "Password save nahi hua" },
        { status: 500 }
      );
    }

    const { error: updateError } = await supabase
      .from("users")
      .update({ password_hash: hashed })
      .eq("id", target.id);
    if (updateError) {
      return NextResponse.json(
        { error: "Password save nahi hua" },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Change password error:", err);
    return NextResponse.json({ error: "Password nahi badla" }, { status: 500 });
  }
}
