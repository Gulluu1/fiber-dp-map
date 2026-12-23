import { NextRequest, NextResponse } from "next/server";
import { serviceClient } from "@/lib/auth/totp";

// Dashboard ke liye: kis role ka Authenticator ON hai. Secret kabhi nahi bhejte.
export async function GET(request: NextRequest) {
  if (request.headers.get("x-user-role") !== "owner") {
    return NextResponse.json(
      { error: "Ye kaam sirf Owner kar sakta hai" },
      { status: 403 }
    );
  }
  const supabase = serviceClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Authentication configuration error" },
      { status: 500 }
    );
  }
  const { data: users, error } = await supabase
    .from("users")
    .select("role, totp_enabled")
    .eq("username", "Balajitelecom");
  if (error || !users) {
    // Migration SQL abhi nahi chala — dono OFF dikhao, saath mein hint
    return NextResponse.json({
      owner: false,
      engineer: false,
      migration_pending: true,
    });
  }
  const status: Record<string, boolean> = {};
  for (const u of users) status[u.role] = Boolean(u.totp_enabled);
  return NextResponse.json({
    owner: status.owner || false,
    engineer: status.engineer || false,
    migration_pending: false,
  });
}
