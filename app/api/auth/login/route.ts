import { NextRequest, NextResponse, after } from "next/server";
import { createHmac, randomInt } from "crypto";
import { makeChallengeToken, serviceClient } from "@/lib/auth/totp";
import { makeSessionToken } from "@/lib/auth/session";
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
    // Speed: rok ki jaanch aur user ki jaankari saath-saath mangao — password
    // ki jaanch tabhi hogi jab rok nahi hai, suraksha waise hi rehti hai.
    // User ke saath TOTP columns bhi aa jate hain, alag query nahi lagti.
    const limits = rateLimitKeys("login", request, username);
    const [lock, usersResult] = await Promise.all([
      checkRateLimit(
        supabase,
        limits.map((l) => l.key)
      ),
      supabase
        .from("users")
        .select(
          "id, role, password_hash, totp_secret, totp_enabled, totp_locked_until"
        )
        .eq("username", username),
    ]);
    if (lock.locked) {
      return NextResponse.json(
        {
          error: `Bahut galat password try hue. ${lock.minutesLeft} minute baad phir try karo.`,
        },
        { status: 429 }
      );
    }

    let users = usersResult.data;
    if (usersResult.error) {
      // TOTP columns abhi nahi bane (migration SQL nahi chala) — bina unke
      // padho, login purane captcha flow par chalega.
      const basic = await supabase
        .from("users")
        .select("id, role, password_hash")
        .eq("username", username);
      users =
        basic.data?.map((u) => ({
          ...u,
          totp_secret: null,
          totp_enabled: false,
          totp_locked_until: null,
        })) ?? null;
      if (basic.error) users = null;
    }

    if (!users || users.length === 0) {
      await recordFailure(supabase, limits);
      return NextResponse.json({ error: "Invalid credentials" }, { status: 401 });
    }

    // Owner aur Engineer dono ki password jaanch saath-saath — pehle ek ke
    // baad dusri hoti thi, isliye der lagti thi. Bcrypt ki taakat waise hi hai.
    const verifyResults = await Promise.all(
      users.map((user) =>
        supabase.rpc("verify_password", {
          password: password,
          stored_hash: user.password_hash,
        })
      )
    );
    const matchedIndex = verifyResults.findIndex(
      (r) => !r.error && r.data
    );
    const matched = matchedIndex >= 0 ? users[matchedIndex] : null;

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

    // Password sahi: galat koshishon ki ginti saaf — jawab bhejne ke baad,
    // taaki login iske liye ruke nahi.
    after(async () => {
      await clearRateLimit(
        supabase,
        limits.map((l) => l.key)
      );
    });

    // Authenticator ON hai? Jaankari user ke saath hi aa gayi hai.
    if (matched.totp_enabled && matched.totp_secret) {
      if (
        matched.totp_locked_until &&
        new Date(matched.totp_locked_until).getTime() > Date.now()
      ) {
        const minutes = Math.ceil(
          (new Date(matched.totp_locked_until).getTime() - Date.now()) / 60000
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

    const sessionToken = makeSessionToken(
      matched.id,
      matched.role,
      matched.password_hash
    );
    if (!sessionToken) {
      return NextResponse.json(
        { error: "Authentication configuration error" },
        { status: 500 }
      );
    }
    return NextResponse.json({ role: matched.role, session_token: sessionToken });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Authentication failed" }, { status: 500 });
  }
}
