import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/customer-server";
import { buildBackupSheets, type BackupData } from "@/lib/backup";
import { buildXlsx } from "@/lib/xlsx";
import { buildMapPdf } from "@/lib/map-pdf";

// Backup/Export — sirf Owner. Excel (.xlsx) ya JSON file download hoti hai.
// Password/code jaisi gupt cheez backup mein kabhi nahi jaati.

async function fetchTable(supabase: ReturnType<typeof getSupabaseAdmin>, table: string) {
  const { data, error } = await supabase.from(table).select("*");
  if (error) {
    // Table na bani ho (jaise customers) to backup baaki data ke saath ban jaye.
    if (error.code === "42P01" || error.code === "PGRST205") return [];
    throw new Error(error.message);
  }
  return data || [];
}

export async function GET(request: NextRequest) {
  const role = request.headers.get("x-user-role");
  if (role !== "owner") {
    return NextResponse.json(
      { error: "Forbidden: Backup sirf Owner le sakta hai" },
      { status: 403 }
    );
  }

  const format = new URL(request.url).searchParams.get("format") || "xlsx";
  const today = new Date().toISOString().slice(0, 10);

  try {
    const supabase = getSupabaseAdmin();
    const [cables, dps, dpOutputs, towers, cableRoutes, customers] = await Promise.all([
      fetchTable(supabase, "cables"),
      fetchTable(supabase, "dps"),
      fetchTable(supabase, "dp_outputs"),
      fetchTable(supabase, "tower_points"),
      fetchTable(supabase, "cable_routes"),
      fetchTable(supabase, "customers"),
    ]);

    const data: BackupData = { cables, dps, dpOutputs, towers, cableRoutes, customers };

    if (format === "pdf") {
      // Map drawing PDF — offline check karne aur print karne ke liye.
      const dateLabel = new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      });
      const pdf = buildMapPdf(data, dateLabel);
      return new NextResponse(Buffer.from(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="fiber-dp-map-drawing-${today}.pdf"`,
        },
      });
    }

    if (format === "json") {
      const body = JSON.stringify(
        { app: "Balaji Telecom Fiber DP Map", backupDate: today, ...data },
        null,
        2
      );
      return new NextResponse(body, {
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="fiber-dp-map-backup-${today}.json"`,
        },
      });
    }

    const xlsx = buildXlsx(buildBackupSheets(data));
    return new NextResponse(Buffer.from(xlsx), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="fiber-dp-map-backup-${today}.xlsx"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Backup nahi ban paya" },
      { status: 500 }
    );
  }
}
