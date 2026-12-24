import { createClient } from "@supabase/supabase-js";

// Customer API ke liye server wala saajha hissa (sirf server par chalta hai).

export function getSupabaseAdmin() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
}

export const CUSTOMERS_TABLE_MISSING_MESSAGE =
  "Customer table abhi bani nahi hai. Pehle Supabase SQL Editor mein customer wala SQL chalao, phir customer add hoga.";

// Table na bani ho to Supabase ka error pehchano, taaki app toote nahi.
export function isCustomersTableMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const message = (error.message || "").toLowerCase();
  return (
    message.includes("customers") &&
    (message.includes("does not exist") ||
      message.includes("schema cache") ||
      message.includes("could not find the table"))
  );
}

export interface CustomerInput {
  name: string;
  user_id: string | null;
  mobile: string | null;
  franchise: "GTPL" | "RADINET";
  dp_id: string | null;
  output_no: number | null;
  power_dbm: number | null;
  plan_speed: string | null;
  expiry_date: string | null;
  note: string | null;
  latitude: number;
  longitude: number;
}

function optionalText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function optionalNumber(value: unknown): number | null | undefined {
  if (value === null || value === undefined || value === "") return null;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) ? num : undefined;
}

// Body ko saaf karke jaancho. Galti ho to Hindi-English message ke saath error.
export function parseCustomerInput(body: Record<string, unknown>): { data: CustomerInput } | { error: string } {
  const name = optionalText(body.name);
  if (!name) return { error: "Customer ka naam zaroor likho." };

  const franchise = body.franchise;
  if (franchise !== "GTPL" && franchise !== "RADINET") {
    return { error: "Franchise GTPL ya RADINET chuno." };
  }

  const latitude = optionalNumber(body.latitude);
  const longitude = optionalNumber(body.longitude);
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
    return { error: "Map par customer ki jagah chuno." };
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return { error: "Jagah galat hai, map par dobara chuno." };
  }

  const outputNo = optionalNumber(body.output_no);
  if (outputNo === undefined || (outputNo !== null && (!Number.isInteger(outputNo) || outputNo <= 0))) {
    return { error: "Output number sahi likho (1, 2, 3...)." };
  }

  const powerDbm = optionalNumber(body.power_dbm);
  if (powerDbm === undefined) {
    return { error: "Power sahi likho, jaise -18.5" };
  }

  const expiryDate = optionalText(body.expiry_date);
  if (expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
    return { error: "Expiry date sahi chuno." };
  }

  return {
    data: {
      name,
      user_id: optionalText(body.user_id),
      mobile: optionalText(body.mobile),
      franchise,
      dp_id: optionalText(body.dp_id),
      output_no: outputNo,
      power_dbm: powerDbm,
      plan_speed: optionalText(body.plan_speed),
      expiry_date: expiryDate,
      note: optionalText(body.note),
      latitude,
      longitude,
    },
  };
}
