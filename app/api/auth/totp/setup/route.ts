import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import {
  formatSecretKey,
  generateTotpSecret,
  loadTotpState,
  MIGRATION_HINT,
  otpauthUri,
  serviceClient,
} from "@/lib/auth/totp";

// Authenticator setup shuru karo (sirf Owner, apne ya Engineer ke liye).
// Naya secret pending mein rakha jata hai; pehla code sahi dalne par hi
// enable hota hai. QR + haath se dalne wali key sirf isi ek baar dikhti hai.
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

    const { data: target, error } = await supabase
      .from("users")
      .select("id")
      .eq("username", "Balajitelecom")
      .eq("role", target_role)
      .single();
    if (error || !target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Migration SQL chala hai ya nahi, pehle pakka karo
    const state = await loadTotpState(supabase, target.id);
    if (!state) {
      return NextResponse.json({ error: MIGRATION_HINT }, { status: 500 });
    }

    const secret = generateTotpSecret();
    const { error: updateError } = await supabase
      .from("users")
      .update({ totp_pending_secret: secret })
      .eq("id", target.id);
    if (updateError) {
      return NextResponse.json({ error: MIGRATION_HINT }, { status: 500 });
    }

    const uri = otpauthUri(secret, target_role);
    const qrDataUrl = await QRCode.toDataURL(uri, { width: 280, margin: 2 });

    return NextResponse.json({
      qr_data_url: qrDataUrl,
      secret_key: formatSecretKey(secret),
      otpauth_uri: uri,
    });
  } catch (err) {
    console.error("TOTP setup error:", err);
    return NextResponse.json({ error: "Setup shuru nahi hua" }, { status: 500 });
  }
}
