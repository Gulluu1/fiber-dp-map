import { NextRequest, NextResponse } from "next/server";
import { makeSessionToken } from "@/lib/auth/session";
import { timingSafeEqual } from "crypto";
import {
  checkChallengeToken,
  hashBackupCode,
  loadTotpState,
  normalizeBackupCode,
  serviceClient,
  TOTP_LOCK_MINUTES,
  TOTP_MAX_ATTEMPTS,
  verifyTotpCode,
} from "@/lib/auth/totp";

// Password ke baad Authenticator code ya backup code verify karo.
// Sahi ho tabhi role/session milta hai.
export async function POST(request: NextRequest) {
  try {
    const { challenge_token, code } = await request.json();
    const userId = checkChallengeToken(String(challenge_token || ""));
    if (!userId) {
      return NextResponse.json(
        { error: "Login session khatam ho gaya. Phir se password dalo." },
        { status: 401 }
      );
    }
    if (!code) {
      return NextResponse.json({ error: "Code likho" }, { status: 400 });
    }

    const supabase = serviceClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Authentication configuration error" },
        { status: 500 }
      );
    }

    const totp = await loadTotpState(supabase, userId);
    if (!totp?.totp_enabled || !totp.totp_secret) {
      return NextResponse.json(
        { error: "Authenticator on nahi hai. Phir se login karo." },
        { status: 400 }
      );
    }
    if (
      totp.totp_locked_until &&
      new Date(totp.totp_locked_until).getTime() > Date.now()
    ) {
      const minutes = Math.ceil(
        (new Date(totp.totp_locked_until).getTime() - Date.now()) / 60000
      );
      return NextResponse.json(
        { error: `Bahut galat code try hue. ${minutes} minute baad phir try karo.` },
        { status: 429 }
      );
    }

    const fail = async () => {
      const attempts = (totp.totp_failed_attempts || 0) + 1;
      if (attempts >= TOTP_MAX_ATTEMPTS) {
        await supabase
          .from("users")
          .update({
            totp_failed_attempts: 0,
            totp_locked_until: new Date(
              Date.now() + TOTP_LOCK_MINUTES * 60 * 1000
            ).toISOString(),
          })
          .eq("id", userId);
        return NextResponse.json(
          {
            error: `Code galat hai. ${TOTP_MAX_ATTEMPTS} galat koshish ho gayi, ${TOTP_LOCK_MINUTES} minute baad phir try karo.`,
          },
          { status: 429 }
        );
      }
      await supabase
        .from("users")
        .update({ totp_failed_attempts: attempts })
        .eq("id", userId);
      return NextResponse.json(
        {
          error: `Code galat hai. ${TOTP_MAX_ATTEMPTS - attempts} koshish bachi hai.`,
        },
        { status: 401 }
      );
    };

    const succeed = async (extra: Record<string, unknown>) => {
      // Counter/attempts ka update jawab se pehle pakka hota hai (replay
      // rok ke liye). Role pehle wali query mein hi aa gaya hai, alag
      // query nahi lagti — isliye code ke baad page jaldi khulta hai.
      await supabase
        .from("users")
        .update({
          totp_failed_attempts: 0,
          totp_locked_until: null,
          ...extra,
        })
        .eq("id", userId);
      if (!totp.role) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
      const sessionToken = makeSessionToken(
        userId,
        totp.role,
        String(totp.password_hash || "")
      );
      if (!sessionToken) {
        return NextResponse.json(
          { error: "Authentication configuration error" },
          { status: 500 }
        );
      }
      return NextResponse.json({ role: totp.role, session_token: sessionToken });
    };

    const cleanDigits = String(code).replace(/\D/g, "");
    // 6-digit Authenticator code
    if (cleanDigits.length === 6 && normalizeBackupCode(String(code)).length === 6) {
      const counter = verifyTotpCode(
        totp.totp_secret,
        cleanDigits,
        totp.totp_last_counter
      );
      if (counter >= 0) {
        return succeed({ totp_last_counter: counter });
      }
      return fail();
    }

    // Backup code (XXXX-XXXX), ek baar use hone ke baad khatm
    const hashes = totp.totp_backup_code_hashes || [];
    const given = hashBackupCode(userId, String(code));
    const idx = hashes.findIndex((h) => {
      const a = Buffer.from(h, "hex");
      const b = Buffer.from(given, "hex");
      return a.length === b.length && timingSafeEqual(a, b);
    });
    if (idx >= 0) {
      const remaining = hashes.filter((_, i) => i !== idx);
      return succeed({ totp_backup_code_hashes: remaining });
    }
    return fail();
  } catch (err) {
    console.error("TOTP verify error:", err);
    return NextResponse.json({ error: "Code verify nahi hua" }, { status: 500 });
  }
}
