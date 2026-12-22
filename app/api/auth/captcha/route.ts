import { NextResponse } from "next/server";
import { createHmac, randomInt } from "crypto";

export async function GET() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i++) code += chars[randomInt(chars.length)];
  const exp = Date.now() + 5 * 60 * 1000;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || "captcha";
  const sig = createHmac("sha256", secret).update(`${code}.${exp}`).digest("hex");
  return NextResponse.json({ code, token: `${exp}.${sig}` });
}
