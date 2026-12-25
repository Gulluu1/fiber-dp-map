import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { logActivity } from "@/lib/activity-server";
import {
  CUSTOMERS_TABLE_MISSING_MESSAGE,
  getSupabaseAdmin,
  isCustomersTableMissing,
  parseCustomerInput,
} from "@/lib/customer-server";

export async function GET(request: NextRequest) {
  const auth = await requireSession(request, ["owner", "engineer"]);
  if (auth instanceof NextResponse) return auth;
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("customers")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    // SQL na chala ho to app toote nahi — customer hissa khaali dikhe.
    if (isCustomersTableMissing(error)) {
      return NextResponse.json({ customers: [], tableMissing: true });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ customers: data, tableMissing: false });
}

export async function POST(request: NextRequest) {
  // Owner aur Engineer dono customer add kar sakte hain.
  const auth = await requireSession(request, ["owner", "engineer"]);
  if (auth instanceof NextResponse) return auth;
  const role = auth.role;

  try {
    const body = await request.json();
    const parsed = parseCustomerInput(body);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const input = parsed.data;

    const supabase = getSupabaseAdmin();

    // DP chuni ho to wo honi chahiye aur franchise milni chahiye
    // (GTPL customer GTPL DP se, RADINET customer RADINET DP se).
    if (input.dp_id) {
      const { data: dp, error: dpError } = await supabase
        .from("dps")
        .select("id, franchise, dp_number")
        .eq("id", input.dp_id)
        .maybeSingle();
      if (dpError) {
        return NextResponse.json({ error: dpError.message }, { status: 500 });
      }
      if (!dp) {
        return NextResponse.json({ error: "Chuni hui DP map par nahi hai." }, { status: 400 });
      }
      if (String(dp.franchise || "").trim().toUpperCase() !== input.franchise) {
        return NextResponse.json(
          { error: `${input.franchise} customer ${dp.franchise} DP (${dp.dp_number}) se nahi jud sakta.` },
          { status: 400 }
        );
      }
    }

    const { data, error } = await supabase
      .from("customers")
      .insert(input)
      .select("*")
      .single();

    if (error) {
      if (isCustomersTableMissing(error)) {
        return NextResponse.json(
          { error: CUSTOMERS_TABLE_MISSING_MESSAGE, code: "CUSTOMERS_TABLE_MISSING" },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await logActivity(supabase, role, "joda", "Customer", data.name);
    return NextResponse.json({ customer: data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
