import { NextRequest, NextResponse } from "next/server";
import {
  generateBackupCodes,
  hashBackupCode,
  loadTotpState,
  MIGRATION_HINT,
  serviceClient,
  verifyTotpCode,
} from "@/lib/auth/totp";

// Setup ka pehla code sahi ho tabhi Authenticator enable hota hai.
// Enable par 8 backup code ek baar dikhte hain (DB mein sirf hash jata hai).
export async function POST(request: NextRequest) {
  try {
    if (request.headers.get("x-user-role") !== "owner") {
      return NextResponse.json(
        { error: "Ye kaam sirf Owner kar sakta hai" },
        { status: 403 }
      );
    }
    const { target_role, code } = await request.json();
    if (target_role !== "owner" && target_role !== "engineer") {
      return NextResponse.json({ error: "Role chuno" }, { status: 400 });
    }
    if (!code) {
      return NextResponse.json(
        { error: "Authenticator app ka 6-digit code likho" },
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
      .select("id")
      .eq("username", "Balajitelecom")
      .eq("role", target_role)
      .single();
    if (error || !target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const state = await loadTotpState(supabase, target.id);
    if (!state) {
      return NextResponse.json({ error: MIGRATION_HINT }, { status: 500 });
    }
    if (!state.totp_pending_secret) {
      return NextResponse.json(
        { error: "Pehle setup shuru karke QR scan karo" },
        { status: 400 }
      );
    }

    const counter = verifyTotpCode(state.totp_pending_secret, String(code), null);
    if (counter < 0) {
      return NextResponse.json(
        { error: "Code galat hai. App mein dikh raha taaza code likho." },
        { status: 401 }
      );
    }

    const backupCodes = generateBackupCodes();
    const { error: updateError } = await supabase
      .from("users")
      .update({
        totp_secret: state.totp_pending_secret,
        totp_pending_secret: null,
        totp_enabled: true,
        totp_backup_code_hashes: backupCodes.map((c) =>
          hashBackupCode(target.id, c)
        ),
        totp_last_counter: counter,
        totp_failed_attempts: 0,
        totp_locked_until: null,
      })
      .eq("id", target.id);
    if (updateError) {
      return NextResponse.json({ error: "Enable nahi hua" }, { status: 500 });
    }

    return NextResponse.json({ success: true, backup_codes: backupCodes });
  } catch (err) {
    console.error("TOTP enable error:", err);
    return NextResponse.json({ error: "Enable nahi hua" }, { status: 500 });
  }
}
