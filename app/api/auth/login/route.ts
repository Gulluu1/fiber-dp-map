import { createClient } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { createHmac } from "crypto";

export async function POST(request: NextRequest) {
  try {
    const { username, password, captcha, captchaToken } = await request.json();

    const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || "captcha";
    const [expStr, sig] = String(captchaToken || "").split(".");
    const expected = createHmac("sha256", secret).update(`${String(captcha || "").toUpperCase()}.${expStr}`).digest("hex");
    if (!captcha || !expStr || Number(expStr) < Date.now() || sig !== expected) {
      return NextResponse.json({ error: "Captcha galat hai" }, { status: 400 });
    }
    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required" },
        { status: 400 }
      );
    }

    // Use service role key to bypass RLS for login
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
      auth: { persistSession: false }
    });

    // Look up user by username (might have multiple roles)
    const { data: users, error } = await supabase
      .from("users")
      .select("role, password_hash")
      .eq("username", username);

    if (error || !users || users.length === 0) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 }
      );
    }

    // Try each user record (owner/engineer) until password matches
    let matchedRole: string | null = null;
    for (const user of users) {
      const { data: passwordMatch, error: verifyError } = await supabase.rpc(
        "verify_password",
        { password: password, stored_hash: user.password_hash }
      );

      if (!verifyError && passwordMatch) {
        matchedRole = user.role;
        break;
      }
    }

    if (!matchedRole) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 }
      );
    }

    return NextResponse.json({ role: matchedRole });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Authentication failed" },
      { status: 500 }
    );
  }
}