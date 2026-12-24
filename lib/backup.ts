import type { XlsxSheet } from "@/lib/xlsx";

// Backup/Export ke liye data ko Excel sheeton mein badalne wala hissa.
// Password/code jaisi koi gupt cheez yahan kabhi nahi aati — sirf map ka data.

type Row = Record<string, unknown>;

export interface BackupData {
  cables: Row[];
  dps: Row[];
  dpOutputs: Row[];
  towers: Row[];
  cableRoutes: Row[];
  customers: Row[];
}

function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function num(value: unknown): number | string {
  const n = typeof value === "number" ? value : Number(value);
  return value !== null && value !== undefined && value !== "" && Number.isFinite(n) ? n : "";
}

export function buildBackupSheets(data: BackupData): XlsxSheet[] {
  const cableName = new Map(data.cables.map((c) => [text(c.id), text(c.name)]));
  const dpName = new Map(data.dps.map((d) => [text(d.id), text(d.dp_number)]));
  const towerName = new Map(data.towers.map((t) => [text(t.id), text(t.name)]));
  const outputsByDp = new Map<string, Row[]>();
  for (const output of data.dpOutputs) {
    const list = outputsByDp.get(text(output.dp_id)) || [];
    list.push(output);
    outputsByDp.set(text(output.dp_id), list);
  }

  const dpRows: (string | number)[][] = [
    ["DP Number", "Franchise", "Cable", "Input Core", "Power (dBm)", "Outputs", "Latitude", "Longitude", "Photo hai", "ID"],
    ...data.dps.map((dp) => {
      const outputs = (outputsByDp.get(text(dp.id)) || [])
        .sort((a, b) => Number(a.output_no) - Number(b.output_no))
        .map((o) => `${o.output_no}: ${text(o.colour)} ${text(o.power_dbm)} dBm`)
        .join("; ");
      return [
        text(dp.dp_number),
        text(dp.franchise),
        cableName.get(text(dp.cable_id)) || "",
        num(dp.input_core_no),
        num(dp.power_dbm),
        outputs,
        num(dp.latitude),
        num(dp.longitude),
        dp.photo_path ? "Haan" : "Nahi",
        text(dp.id),
      ];
    }),
  ];

  const towerRows: (string | number)[][] = [
    ["Tower Naam", "Franchise", "Latitude", "Longitude", "Description", "Photo hai", "ID"],
    ...data.towers.map((t) => [
      text(t.name),
      text(t.franchise),
      num(t.latitude),
      num(t.longitude),
      text(t.description),
      t.photo_path ? "Haan" : "Nahi",
      text(t.id),
    ]),
  ];

  const routeRows: (string | number)[][] = [
    ["Franchise", "Cable", "Kahan se", "Kahan tak", "Lambai (meter)", "Points", "ID"],
    ...data.cableRoutes.map((r) => {
      const source =
        r.source_type === "tower"
          ? `Tower: ${towerName.get(text(r.source_id)) || text(r.source_id)}`
          : `DP: ${dpName.get(text(r.source_id)) || text(r.source_id)}`;
      const target = `DP: ${dpName.get(text(r.target_id)) || text(r.target_id)}`;
      const coords = (r.route_geometry as { coordinates?: unknown[] } | null)?.coordinates;
      return [
        text(r.franchise),
        cableName.get(text(r.cable_id)) || "",
        source,
        target,
        num(r.length_meters),
        Array.isArray(coords) ? coords.length : "",
        text(r.id),
      ];
    }),
  ];

  const customerRows: (string | number)[][] = [
    ["Naam", "User ID", "Mobile", "Franchise", "DP", "Output", "Power (dBm)", "Speed", "Expiry", "Cable Lambai (meter)", "Latitude", "Longitude", "Note", "ID"],
    ...data.customers.map((c) => [
      text(c.name),
      text(c.user_id),
      text(c.mobile),
      text(c.franchise),
      dpName.get(text(c.dp_id)) || "",
      num(c.output_no),
      num(c.power_dbm),
      text(c.plan_speed),
      text(c.expiry_date),
      num(c.route_length_meters),
      num(c.latitude),
      num(c.longitude),
      text(c.note),
      text(c.id),
    ]),
  ];

  const cableRows: (string | number)[][] = [
    ["Cable Naam", "Franchise", "Core Count", "ID"],
    ...data.cables.map((c) => [text(c.name), text(c.franchise), num(c.core_count), text(c.id)]),
  ];

  return [
    { name: "DP", rows: dpRows },
    { name: "Tower", rows: towerRows },
    { name: "Cable Lines", rows: routeRows },
    { name: "Customers", rows: customerRows },
    { name: "Cables", rows: cableRows },
  ];
}
