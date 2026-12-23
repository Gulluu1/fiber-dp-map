import { NextRequest, NextResponse } from "next/server";
import { MIGRATION_HINT, serviceClient } from "@/lib/auth/totp";

// Authenticator band/reset karo (sirf Owner). Purana code aur backup code
// band ho jayenge; login phir captcha par aayega jab tak naya setup na ho.
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-user-role") !== "owner") {
      return NextResponse.json(
        { error: "Ye kaam sirf Owner kar sakta hai" },
        { status: 403 }
      );
    }
    const { target_role } = await request.json();
    if (target_role !== "owner" && target_role !== "engineer") {
      return NextResponse.json({ error: "Role chuno" }, { status: 400 });
    }

    const supabase = serviceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Authentication configuration error" },
        { status: 500 }
      );
    }

    const { data: updated, error } = await supabase
      .from("users")
      .update({
        totp_secret: null,
        totp_pending_secret: null,
        totp_enabled: false,
        totp_backup_code_hashes: null,
        totp_last_counter: null,
        totp_failed_attempts: 0,
        totp_locked_until: null,
      })
      .eq("username", "Balajitelecom")
      .eq("role", target_role)
      .select("id");
    if (error) {
      return NextResponse.json({ error: MIGRATION_HINT }, { status: 500 });
    }
    if (!updated || updated.length === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("TOTP reset error:", err);
    return NextResponse.json({ error: "Reset nahi hua" }, { status: 500 });
  }
}
