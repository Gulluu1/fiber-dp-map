import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import {
  checkRateLimit,
  clearRateLimit,
  rateLimitKeys,
  recordFailure,
} from "@/lib/auth/rate-limit";

function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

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
      return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    }

    if (new_password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters" },
        { status: 400 }
      );
    }

    // Service role key: RLS bypass, login route jaisa hi
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

    if (!serviceRoleKey) {
      console.error("SUPABASE_SERVICE_ROLE_KEY not configured");
      return NextResponse.json(
        { error: "Authentication configuration error" },
        { status: 500 }
      );
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    // Login suraksha: baar-baar galat number try karke password badalne ki
    // koshish par kuch der rok.
    // (auth_rate_limits table na bani ho to rok band rehti hai, reset chalta hai.)
    const limits = rateLimitKeys("forgot", request, username, role);
    const lock = await checkRateLimit(
      supabase,
      limits.map((l) => l.key)
    );
    if (lock.locked) {
      return NextResponse.json(
        {
          error: `Bahut galat koshish ho gayi. ${lock.minutesLeft} minute baad phir try karo.`,
        },
        { status: 429 }
      );
    }
    const fail = async (message: string, status: number) => {
      const failed = await recordFailure(supabase, limits);
      if (failed.locked) {
        return NextResponse.json(
          {
            error: `${message} Bahut galat koshish ho gayi, ${failed.minutesLeft} minute baad phir try karo.`,
          },
          { status: 429 }
        );
      }
      return NextResponse.json({ error: message }, { status });
    };

    const { data: user, error } = await supabase
      .from("users")
      .select("id, phone_number")
      .eq("username", username)
      .eq("role", role)
      .single();

    if (error || !user) {
      return fail("User not found", 404);
    }

    if (!user.phone_number) {
      return fail("Is role ka number save nahi hai", 401);
    }

    if (normalizePhone(user.phone_number) !== normalizePhone(phone_number)) {
      return fail("Number galat hai", 401);
    }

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

    // Reset sahi ho gaya: galat koshishon ki ginti saaf.
    await clearRateLimit(
      supabase,
      limits.map((l) => l.key)
    );

    return NextResponse.json({
      success: true,
      message: "Password updated successfully",
    });
  } catch (err) {
    console.error("Forgot password error:", err);
    return NextResponse.json(
      { error: "Password reset failed" },
      { status: 500 }
    );
  }
}
