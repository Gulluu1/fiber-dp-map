import { NextRequest, NextResponse } from "next/server";
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { serviceClient } from "@/lib/auth/totp";

// Asli session token (server-only).
// Login (password + Authenticator code / captcha) safal hone par server
// sign kiya hua token deta hai. Har API usi token se role pehchanti hai —
// browser ke bheje hue "x-user-role" header par ab koi bharosa nahi,
// koi header badalkar Owner nahi ban sakta.
//
// Token mein password ka fingerprint bhi hai: password badalte hi
// (Change Password ya Forgot Password se) purana token band ho jata hai.
// Chaabi: SESSION_SECRET env ho to wo, warna SUPABASE_SERVICE_ROLE_KEY
// (dono sirf server par rehte hain, page par kabhi nahi jate).

export type SessionRole = "owner" | "engineer";

export interface Session {
  userId: string;
  role: SessionRole;
}

const SESSION_HOURS = 12;

function serverSecret(): string | null {
  return (
    process.env.SESSION_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    null
  );
}

function sign(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function passwordFingerprint(secret: string, passwordHash: string): string {
  return createHmac("sha256", secret)
    .update(`pwd:${passwordHash}`)
    .digest("hex")
    .slice(0, 24);
}

export function makeSessionToken(
  userId: string,
  role: string,
  passwordHash: string
): string | null {
  const secret = serverSecret();
  if (!secret || (role !== "owner" && role !== "engineer")) return null;
  const exp = Date.now() + SESSION_HOURS * 60 * 60 * 1000;
  const payload = [
    "v1",
    userId,
    role,
    String(exp),
    passwordFingerprint(secret, passwordHash),
  ].join(".");
  return `${payload}.${sign(secret, `session:${payload}`)}`;
}

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && ba.length > 0 && timingSafeEqual(ba, bb);
}

// Ek hi token baar-baar database se na jaanchna pade — 30 second ki
// chhoti yaad. Password badalne par zyada se zyada 30 second mein
// purana token har jagah band ho jata hai.
const verifyCache = new Map<string, { session: Session; until: number }>();

export async function verifySession(
  request: NextRequest
): Promise<Session | null> {
  const secret = serverSecret();
  if (!secret) return null;
  const header = request.headers.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!token) return null;

  const parts = token.split(".");
  if (parts.length !== 6 || parts[0] !== "v1") return null;
  const [, userId, role, expStr, fingerprint, sig] = parts;
  if (role !== "owner" && role !== "engineer") return null;
  if (!userId || !Number.isFinite(Number(expStr)) || Number(expStr) < Date.now()) {
    return null;
  }
  const payload = parts.slice(0, 5).join(".");
  if (!safeEqualHex(sig, sign(secret, `session:${payload}`))) return null;

  const cacheKey = createHash("sha256").update(token).digest("hex");
  const cached = verifyCache.get(cacheKey);
  if (cached && cached.until > Date.now()) return cached.session;

  // Database se pakka karo: user hai, role wahi hai, password nahi badla.
  const supabase = serviceClient();
  if (!supabase) return null;
  const { data: user, error } = await supabase
    .from("users")
    .select("id, role, password_hash")
    .eq("id", userId)
    .maybeSingle();
  if (error || !user || user.role !== role) return null;
  if (
    !safeEqualHex(
      fingerprint,
      passwordFingerprint(secret, String(user.password_hash || ""))
    )
  ) {
    return null;
  }

  const session: Session = { userId, role };
  if (verifyCache.size > 200) verifyCache.clear();
  verifyCache.set(cacheKey, { session, until: Date.now() + 30 * 1000 });
  return session;
}

// Route ke shuru mein lagao:
//   const auth = await requireSession(request, ["owner"]);
//   if (auth instanceof NextResponse) return auth;
//   // auth.role pakka role hai
export async function requireSession(
  request: NextRequest,
  roles: SessionRole[]
): Promise<Session | NextResponse> {
  const session = await verifySession(request);
  if (!session) {
    return NextResponse.json(
      { error: "Login khatam ho gaya hai. Phir se login karo." },
      { status: 401 }
    );
  }
  if (!roles.includes(session.role)) {
    return NextResponse.json(
      { error: "Ye kaam sirf Owner kar sakta hai" },
      { status: 403 }
    );
  }
  return session;
}
