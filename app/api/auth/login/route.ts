import { NextRequest, NextResponse } from "next/server";
import { createHmac, randomInt } from "crypto";
import {
  loadTotpState,
  makeChallengeToken,
  serviceClient,
} from "@/lib/auth/totp";
import {
  checkRateLimit,
  clearRateLimit,
  rateLimitKeys,
  recordFailure,
} from "@/lib/auth/rate-limit";

// Login flow:
// - Password galat -> 401.
// - Password sahi + us role ka Authenticator (TOTP) ON -> code screen
//   (captcha nahi). Bina code session nahi banta.
// - Password sahi + TOTP OFF -> purana captcha. Captcha na bheja ho to
//   captcha code/token wapas bhejte hain, page captcha screen dikhata hai.
export async function POST(request: NextRequest) {
  try {
    const { username, password, captcha, captchaToken } = await request.json();
    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required" },
        { status: 400 }
      );
    }

    const supabase = serviceClient();
    if (!supabase) {
      console.error("SUPABASE_SERVICE_ROLE_KEY not configured");
      return NextResponse.json(
        { error: "Authentication configuration error" },
        { status: 500 }
      );
    }

    // Login suraksha: baar-baar galat password par kuch der rok.
    // (auth_rate_limits table na bani ho to rok band rehti hai, login chalta hai.)
    const limits = rateLimitKeys("login", request, username);
    const lock = await checkRateLimit(
      supabase,
      limits.map((l) => l.key)
    );
    if (lock.locked) {
      return NextResponse.json(
        {
          error: `Bahut galat password try hue. ${lock.minutesLeft} minute baad phir try karo.`,
        },
        { status: 429 }
      );
    }

    const { data: users, error } = await supabase
      .from("users")
      .select("id, role, password_hash")
      .eq("username", username);

    if (error || !users || users.length === 0) {
      await recordFailure(supabase, limits);
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    let matched: (typeof users)[number] | null = null;
    for (const user of users) {
      const { data: passwordMatch, error: verifyError } = await supabase.rpc(
        "verify_password",
        { password: password, stored_hash: user.password_hash }
      );
      if (!verifyError && passwordMatch) {
        matched = user;
        break;
      }
    }

    if (!matched) {
      const failed = await recordFailure(supabase, limits);
      if (failed.locked) {
        return NextResponse.json(
          {
            error: `Password galat hai. Bahut galat koshish ho gayi, ${failed.minutesLeft} minute baad phir try karo.`,
          },
          { status: 429 }
        );
      }
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    // Password sahi: galat koshishon ki ginti saaf.
    await clearRateLimit(
      supabase,
      limits.map((l) => l.key)
    );

    // Authenticator ON hai? (Migration SQL nahi chala to state null = OFF)
    const totp = await loadTotpState(supabase, matched.id);
    if (totp?.totp_enabled && totp.totp_secret) {
      if (
        totp.totp_locked_until &&
        new Date(totp.totp_locked_until).getTime() > Date.now()
      ) {
        const minutes = Math.ceil(
          (new Date(totp.totp_locked_until).getTime() - Date.now()) / 60000
        );
        return NextResponse.json(
          {
            error: `Bahut galat code try hue. ${minutes} minute baad phir try karo.`,
          },
          { status: 429 }
        );
      }
      return NextResponse.json({
        totp_required: true,
        challenge_token: makeChallengeToken(matched.id),
      });
    }

    // TOTP OFF: purana captcha flow
    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || "captcha";
    if (!captcha || !captchaToken) {
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let code = "";
      for (let i = 0; i < 5; i++) code += chars[randomInt(chars.length)];
      const exp = Date.now() + 5 * 60 * 1000;
      const sig = createHmac("sha256", secret)
        .update(`${code}.${exp}`)
        .digest("hex");
      return NextResponse.json({
        captcha_required: true,
        code,
        token: `${exp}.${sig}`,
      });
    }
    const [expStr, sig] = String(captchaToken).split(".");
    const expected = createHmac("sha256", secret)
      .update(`${String(captcha).toUpperCase()}.${expStr}`)
      .digest("hex");
    if (!expStr || Number(expStr) < Date.now() || sig !== expected) {
      return NextResponse.json({ error: "Captcha galat hai" }, { status: 400 });
    }

    return NextResponse.json({ role: matched.role });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Authentication failed" }, { status: 500 });
  }
}
