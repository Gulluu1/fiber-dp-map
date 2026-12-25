import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";

// Authenticator app (TOTP, RFC 6238) — server-only helper.
// Google Authenticator jaisi app har 30 second mein naya 6-digit code deti hai.
// Koi SMS/DLT kharcha nahi, bilkul free.

export const TOTP_MAX_ATTEMPTS = 5;
export const TOTP_LOCK_MINUTES = 15;
export const BACKUP_CODE_COUNT = 8;

export function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function serverSecret(): string {
  return process.env.SUPABASE_SERVICE_ROLE_KEY || "totp-secret";
}

// ---- Base32 (RFC 4648), Authenticator secret ke liye ----

const BASE32_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32_CHARS[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    out += BASE32_CHARS[(value << (5 - bits)) & 31];
  }
  return out;
}

export function base32Decode(str: string): Buffer {
  const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | BASE32_CHARS.indexOf(ch);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function formatSecretKey(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim();
}

export function otpauthUri(secret: string, role: string): string {
  const issuer = "Balaji Telecom";
  const account = role === "owner" ? "Balajitelecom (Owner)" : "Balajitelecom (Engineer)";
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

// ---- TOTP code (RFC 4226 HOTP + RFC 6238 time step) ----

export function hotpCode(secretBase32: string, counter: number): string {
  const key = base32Decode(secretBase32);
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(counter));
  const hash = createHmac("sha1", key).update(msg).digest();
  const offset = hash[hash.length - 1] & 0x0f;
  const binary =
    ((hash[offset] & 0x7f) << 24) |
    ((hash[offset + 1] & 0xff) << 16) |
    ((hash[offset + 2] & 0xff) << 8) |
    (hash[offset + 3] & 0xff);
  return String(binary % 1000000).padStart(6, "0");
}

export function currentCounter(nowMs = Date.now()): number {
  return Math.floor(nowMs / 30000);
}

// Code sahi hai to uska counter wapas, warna -1.
// ±1 window (30 sec aage-peeche) chalega; pehle use hua counter (replay) nahi chalega.
export function verifyTotpCode(
  secretBase32: string,
  code: string,
  lastUsedCounter: number | null
): number {
  const clean = String(code || "").replace(/\D/g, "");
  if (clean.length !== 6) return -1;
  const now = currentCounter();
  for (const counter of [now - 1, now, now + 1]) {
    if (lastUsedCounter !== null && counter <= lastUsedCounter) continue;
    const expected = hotpCode(secretBase32, counter);
    const a = Buffer.from(expected);
    const b = Buffer.from(clean);
    if (a.length === b.length && timingSafeEqual(a, b)) return counter;
  }
  return -1;
}

// ---- Backup codes (ek baar use, hash karke DB mein) ----

const BACKUP_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

export function generateBackupCodes(): string[] {
  const codes: string[] = [];
  for (let i = 0; i < BACKUP_CODE_COUNT; i++) {
    let raw = "";
    for (let j = 0; j < 8; j++) raw += BACKUP_CHARS[randomInt(BACKUP_CHARS.length)];
    codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
  }
  return codes;
}

export function normalizeBackupCode(code: string): string {
  return String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function hashBackupCode(userId: string, code: string): string {
  return createHmac("sha256", serverSecret())
    .update(`backup:${userId}:${normalizeBackupCode(code)}`)
    .digest("hex");
}

// ---- Login challenge token: password sahi hone ke baad, code se pehle ----

export function makeChallengeToken(userId: string): string {
  const exp = Date.now() + 5 * 60 * 1000;
  const sig = createHmac("sha256", serverSecret())
    .update(`totp-login:${userId}.${exp}`)
    .digest("hex");
  return `${userId}.${exp}.${sig}`;
}

export function checkChallengeToken(token: string): string | null {
  const [userId, expStr, sig] = String(token || "").split(".");
  if (!userId || !expStr || Number(expStr) < Date.now() || !sig) return null;
  const expected = createHmac("sha256", serverSecret())
    .update(`totp-login:${userId}.${expStr}`)
    .digest("hex");
  const a = Buffer.from(sig, "hex");
  const b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return userId;
}

// users table se TOTP columns padho. Migration SQL abhi nahi chala hai to
// error aayega — tab null wapas, login purane captcha flow par chalega (lock nahi hoga).
export interface TotpState {
  // Role bhi saath aata hai taaki code verify ke baad alag query na lage.
  role?: string;
  password_hash?: string;
  totp_secret: string | null;
  totp_pending_secret: string | null;
  totp_enabled: boolean;
  totp_backup_code_hashes: string[] | null;
  totp_last_counter: number | null;
  totp_failed_attempts: number;
  totp_locked_until: string | null;
}

export async function loadTotpState(
  supabase: SupabaseClient,
  userId: string
): Promise<TotpState | null> {
  const { data, error } = await supabase
    .from("users")
    .select(
      "role, password_hash, totp_secret, totp_pending_secret, totp_enabled, totp_backup_code_hashes, totp_last_counter, totp_failed_attempts, totp_locked_until"
    )
    .eq("id", userId)
    .single();
  if (error || !data) return null;
  return data as TotpState;
}

export const MIGRATION_HINT =
  "Authenticator system taiyaar nahi hai (database mein TOTP columns nahi bane). Pehle migration SQL chalao.";
