import type { SupabaseClient } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";

// Login suraksha (rate limiting): baar-baar galat password / galat phone
// number try karne par kuch der ke liye rok.
// Ginti Supabase ki auth_rate_limits table mein rehti hai, kyunki serverless
// par in-memory ginti bharosemand nahi hoti (har request alag machine par
// ja sakti hai).
//
// Table na bani ho (migration SQL abhi nahi chala) to ye helper chup-chaap
// "rok nahi hai" bol deta hai — login kabhi tootta nahi, sirf rok band
// rehti hai jab tak SQL nahi chalta.

export const RATE_LIMIT_MAX_ATTEMPTS = 5; // ek IP + ek username
export const RATE_LIMIT_USERNAME_MAX_ATTEMPTS = 20; // sirf username, har IP mila kar
export const RATE_LIMIT_LOCK_MINUTES = 15;

export interface RateLimitState {
  fail_count: number;
  locked_until: string | null;
}

export interface RateLimitCheck {
  locked: boolean;
  minutesLeft: number;
}

// ---- Shudh (pure) hisaab — mock test isi par chalta hai ----

export function lockCheck(
  state: RateLimitState | null,
  nowMs: number
): RateLimitCheck {
  if (state?.locked_until) {
    const until = new Date(state.locked_until).getTime();
    if (until > nowMs) {
      return { locked: true, minutesLeft: Math.ceil((until - nowMs) / 60000) };
    }
  }
  return { locked: false, minutesLeft: 0 };
}

// Ek aur galat koshish ke baad nayi haalat.
// Limit poori ho jaye to lock lagta hai aur ginti 0 ho jati hai, taaki
// lock khulne ke baad taazi 5 koshish milein (purani ginti chipki na rahe).
export function nextFailureState(
  state: RateLimitState | null,
  maxAttempts: number,
  nowMs: number
): RateLimitState & { justLocked: boolean } {
  // Purana lock khatam ho chuka ho to ginti nayi shuru karo.
  const base =
    state?.locked_until && new Date(state.locked_until).getTime() <= nowMs
      ? 0
      : state?.fail_count || 0;
  const count = base + 1;
  if (count >= maxAttempts) {
    return {
      fail_count: 0,
      locked_until: new Date(
        nowMs + RATE_LIMIT_LOCK_MINUTES * 60 * 1000
      ).toISOString(),
      justLocked: true,
    };
  }
  return { fail_count: count, locked_until: null, justLocked: false };
}

// ---- IP nikaalna (Vercel par x-forwarded-for mein asli IP aata hai) ----

export function clientIp(request: NextRequest): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") || "unknown";
}

// ---- Table se padhna/likhna (galti par fail-open: login nahi rukta) ----

// Saari chaabiyon ki haalat EK hi query mein — pehle har chaabi ke liye
// alag chakkar lagta tha, login dheema hota tha.
async function loadStates(
  supabase: SupabaseClient,
  keys: string[]
): Promise<Map<string, RateLimitState>> {
  const states = new Map<string, RateLimitState>();
  try {
    const { data, error } = await supabase
      .from("auth_rate_limits")
      .select("key, fail_count, locked_until")
      .in("key", keys);
    if (error || !data) return states;
    for (const row of data as (RateLimitState & { key: string })[]) {
      states.set(row.key, {
        fail_count: row.fail_count,
        locked_until: row.locked_until,
      });
    }
  } catch {
    // Table na ho to khaali — rok band, login chalta rahega.
  }
  return states;
}

// Dono chaabiyon par rok hai kya? (IP+username wali, aur sirf username wali)
export async function checkRateLimit(
  supabase: SupabaseClient,
  keys: string[]
): Promise<RateLimitCheck> {
  const now = Date.now();
  const states = await loadStates(supabase, keys);
  for (const key of keys) {
    const check = lockCheck(states.get(key) || null, now);
    if (check.locked) return check;
  }
  return { locked: false, minutesLeft: 0 };
}

// Galat koshish gin lo. Koi chaabi limit par pahunchi to lock ki jaankari do.
// Padhna ek query mein, likhna bhi ek hi upsert mein.
export async function recordFailure(
  supabase: SupabaseClient,
  limits: { key: string; maxAttempts: number }[]
): Promise<RateLimitCheck> {
  const now = Date.now();
  const states = await loadStates(
    supabase,
    limits.map((l) => l.key)
  );
  let result: RateLimitCheck = { locked: false, minutesLeft: 0 };
  const rows = limits.map(({ key, maxAttempts }) => {
    const next = nextFailureState(states.get(key) || null, maxAttempts, now);
    if (next.justLocked) {
      result = { locked: true, minutesLeft: RATE_LIMIT_LOCK_MINUTES };
    }
    return {
      key,
      fail_count: next.fail_count,
      locked_until: next.locked_until,
      updated_at: new Date().toISOString(),
    };
  });
  try {
    await supabase
      .from("auth_rate_limits")
      .upsert(rows, { onConflict: "key" });
  } catch {
    // Table na ho to chup raho — login chalta rahega.
  }
  return result;
}

// Sahi login/reset par ginti saaf kar do.
export async function clearRateLimit(
  supabase: SupabaseClient,
  keys: string[]
): Promise<void> {
  try {
    await supabase.from("auth_rate_limits").delete().in("key", keys);
  } catch {
    // Table na ho to koi baat nahi.
  }
}

// Login aur Forgot Password dono ke liye chaabiyan banane ka ek hi tareeka.
export function rateLimitKeys(
  action: "login" | "forgot",
  request: NextRequest,
  username: string,
  role?: string
): { key: string; maxAttempts: number }[] {
  const name = String(username || "").trim().toLowerCase();
  const suffix = role ? `:${role}` : "";
  return [
    {
      key: `${action}:ip:${clientIp(request)}:${name}${suffix}`,
      maxAttempts: RATE_LIMIT_MAX_ATTEMPTS,
    },
    {
      key: `${action}:user:${name}${suffix}`,
      maxAttempts: RATE_LIMIT_USERNAME_MAX_ATTEMPTS,
    },
  ];
}
