import { NextRequest, NextResponse } from "next/server";
import {
  CUSTOMERS_TABLE_MISSING_MESSAGE,
  getSupabaseAdmin,
  isCustomersTableMissing,
  parseCustomerInput,
} from "@/lib/customer-server";

// Edit: Owner + Engineer dono. Delete: sirf Owner (API par bhi pakka).
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner" && role !== "engineer") {
    return NextResponse.json(
      { error: "Forbidden: Login karke hi customer edit hoga" },
      { status: 403 }
    );
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const parsed = parseCustomerInput(body);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const input = parsed.data;

    const supabase = getSupabaseAdmin();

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
      if (dp.franchise !== input.franchise) {
        return NextResponse.json(
          { error: `${input.franchise} customer ${dp.franchise} DP (${dp.dp_number}) se nahi jud sakta.` },
          { status: 400 }
        );
      }
    }

    const { data, error } = await supabase
      .from("customers")
      .update({ ...input, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .maybeSingle();

    if (error) {
      if (isCustomersTableMissing(error)) {
        return NextResponse.json(
          { error: CUSTOMERS_TABLE_MISSING_MESSAGE, code: "CUSTOMERS_TABLE_MISSING" },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ error: "Customer nahi mila." }, { status: 404 });
    }

    return NextResponse.json({ customer: data });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner") {
    return NextResponse.json(
      { error: "Forbidden: Customer delete sirf Owner kar sakta hai" },
      { status: 403 }
    );
  }

  const { id } = await params;
  const supabase = getSupabaseAdmin();

  const { data, error } = await supabase
    .from("customers")
    .delete()
    .eq("id", id)
    .select("id");

  if (error) {
    if (isCustomersTableMissing(error)) {
      return NextResponse.json(
        { error: CUSTOMERS_TABLE_MISSING_MESSAGE, code: "CUSTOMERS_TABLE_MISSING" },
        { status: 503 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data || data.length === 0) {
    return NextResponse.json({ error: "Customer nahi mila." }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
