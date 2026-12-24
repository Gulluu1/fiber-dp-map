import type { BackupData } from "@/lib/backup";

// Map drawing PDF — poora map ek page ki drawing ki tarah, offline khule, print ho sake.
// Koi bahari library nahi: PDF yahin haath se banti hai (jaise lib/xlsx.ts).
// DP/Tower/Customer asli coordinates ke hisaab se sahi jagah par bante hain,
// cable lines franchise ke rang mein, beech centre mein metre label.

type Row = Record<string, unknown>;

const PAGE_W = 842; // A4 landscape
const PAGE_H = 595;
const MARGIN = 36;
const HEADER_H = 52;
const FOOTER_H = 34;

const COLORS: Record<string, [number, number, number]> = {
  GTPL: [0.02, 0.59, 0.41], // #059669 gehra hara, safed par saaf dikhe
  RADINET: [0.85, 0.47, 0.02], // #d97706
  CUSTOMER: [0.01, 0.52, 0.78], // aasmaani
  INK: [0.09, 0.13, 0.11],
  MUTED: [0.42, 0.47, 0.45],
  FRAME: [0.78, 0.83, 0.8],
  BG: [0.96, 0.98, 0.96],
  WHITE: [1, 1, 1],
};

function text(value: unknown): string {
  if (value === null || value === undefined) return "";
  return String(value);
}

function num(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(value);
  return value !== null && value !== undefined && value !== "" && Number.isFinite(n) ? n : null;
}

function franchiseOf(row: Row): "GTPL" | "RADINET" {
  return text(row.franchise).trim().toUpperCase() === "RADINET" ? "RADINET" : "GTPL";
}

// PDF ke aam font mein sirf Latin akshar chalte hain — baaki saaf kar do.
function pdfText(value: string): string {
  return value
    .replace(/[—–]/g, "-")
    .replace(/[^\x20-\x7E]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)")
    .trim();
}

function textWidth(value: string, size: number): number {
  return value.length * size * 0.58;
}

interface Pt {
  lat: number;
  lng: number;
}

function routePoints(row: Row): Pt[] {
  const coords = (row.route_geometry as { coordinates?: unknown } | null)?.coordinates;
  if (!Array.isArray(coords)) return [];
  const points: Pt[] = [];
  for (const coord of coords) {
    if (!Array.isArray(coord) || coord.length < 2) continue;
    const lng = num(coord[0]);
    const lat = num(coord[1]);
    if (lat === null || lng === null) continue;
    points.push({ lat, lng });
  }
  return points.length >= 2 ? points : [];
}

function haversine(a: Pt, b: Pt): number {
  const r = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return r * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function lineLength(points: Pt[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) total += haversine(points[i], points[i + 1]);
  return total;
}

// Line ke bilkul beech wala point (kul lambai ke aadhe par) — metre label wahan lagega.
function centrePoint(points: Pt[]): Pt {
  const total = lineLength(points);
  if (total === 0) return points[0];
  let walked = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const seg = haversine(points[i], points[i + 1]);
    if (walked + seg >= total / 2 && seg > 0) {
      const t = (total / 2 - walked) / seg;
      return {
        lat: points[i].lat + (points[i + 1].lat - points[i].lat) * t,
        lng: points[i].lng + (points[i + 1].lng - points[i].lng) * t,
      };
    }
    walked += seg;
  }
  return points[points.length - 1];
}

function dpShortLabel(dpNumber: string, franchise: "GTPL" | "RADINET"): string {
  const digits = dpNumber.match(/(\d+)\s*$/);
  if (!digits) return dpNumber || "DP";
  // Dono franchise mein DP 001 ho sakta hai — drawing mein alag pehchan rahe.
  return franchise === "RADINET" ? `RADINET ${digits[1]}` : `DP ${digits[1]}`;
}

export function buildMapPdf(data: BackupData, dateLabel: string): Uint8Array {
  const ops: string[] = [];
  const color = (c: [number, number, number], stroke = false) =>
    ops.push(`${c[0]} ${c[1]} ${c[2]} ${stroke ? "RG" : "rg"}`);
  const rect = (x: number, y: number, w: number, h: number, fill = true, stroke = false) =>
    ops.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re ${fill && stroke ? "B" : fill ? "f" : "S"}`);
  const line = (pts: [number, number][], width: number, dash = "") => {
    if (pts.length < 2) return;
    ops.push(`${width} w`);
    ops.push(dash ? `[${dash}] 0 d` : "[] 0 d");
    ops.push(`${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} m`);
    for (const [x, y] of pts.slice(1)) ops.push(`${x.toFixed(1)} ${y.toFixed(1)} l`);
    ops.push("S");
    ops.push("[] 0 d");
  };
  const circle = (cx: number, cy: number, r: number, fill = true, stroke = false) => {
    const k = r * 0.5523;
    ops.push(
      `${(cx + r).toFixed(1)} ${cy.toFixed(1)} m ` +
        `${(cx + r).toFixed(1)} ${(cy + k).toFixed(1)} ${(cx + k).toFixed(1)} ${(cy + r).toFixed(1)} ${cx.toFixed(1)} ${(cy + r).toFixed(1)} c ` +
        `${(cx - k).toFixed(1)} ${(cy + r).toFixed(1)} ${(cx - r).toFixed(1)} ${(cy + k).toFixed(1)} ${(cx - r).toFixed(1)} ${cy.toFixed(1)} c ` +
        `${(cx - r).toFixed(1)} ${(cy - k).toFixed(1)} ${(cx - k).toFixed(1)} ${(cy - r).toFixed(1)} ${cx.toFixed(1)} ${(cy - r).toFixed(1)} c ` +
        `${(cx + k).toFixed(1)} ${(cy - r).toFixed(1)} ${(cx + r).toFixed(1)} ${(cy - k).toFixed(1)} ${(cx + r).toFixed(1)} ${cy.toFixed(1)} c ` +
        (fill && stroke ? "B" : fill ? "f" : "S")
    );
  };
  const label = (
    value: string,
    x: number,
    y: number,
    size: number,
    c: [number, number, number],
    align: "left" | "center" | "right" = "left",
    bold = false
  ) => {
    const clean = pdfText(value);
    if (!clean) return;
    const w = textWidth(clean, size);
    const tx = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    color(c);
    ops.push(
      `BT /${bold ? "F2" : "F1"} ${size} Tf ${tx.toFixed(1)} ${y.toFixed(1)} Td (${clean}) Tj ET`
    );
  };
  // Naam ke peeche halka safed dabba, taaki line ke upar bhi saaf padha jaye.
  const boxedLabel = (value: string, x: number, y: number, size: number, c: [number, number, number], bold = false) => {
    const clean = pdfText(value);
    if (!clean) return;
    const w = textWidth(clean, size) + 6;
    // Naam page ke kinare se bahar na jaye.
    x = Math.min(Math.max(x, MARGIN + w / 2), PAGE_W - MARGIN - w / 2);
    color(COLORS.WHITE);
    rect(x - w / 2, y - 2.5, w, size + 4);
    color(COLORS.FRAME, true);
    ops.push("0.5 w");
    rect(x - w / 2, y - 2.5, w, size + 4, false, true);
    label(clean, x, y, size, c, "center", bold);
  };

  // ---- Data taiyaar karo ----
  interface Node extends Pt {
    id: string;
    name: string;
    franchise: "GTPL" | "RADINET";
  }
  const dps: Node[] = data.dps
    .map((d) => ({
      id: text(d.id),
      name: dpShortLabel(text(d.dp_number), franchiseOf(d)),
      franchise: franchiseOf(d),
      lat: num(d.latitude) ?? NaN,
      lng: num(d.longitude) ?? NaN,
    }))
    .filter((d) => Number.isFinite(d.lat) && Number.isFinite(d.lng));
  const towers: Node[] = data.towers
    .map((t) => ({
      id: text(t.id),
      name: text(t.name) || "Tower",
      franchise: franchiseOf(t),
      lat: num(t.latitude) ?? NaN,
      lng: num(t.longitude) ?? NaN,
    }))
    .filter((t) => Number.isFinite(t.lat) && Number.isFinite(t.lng));
  const customers: (Node & { dpId: string })[] = data.customers
    .map((c) => ({
      id: text(c.id),
      name: text(c.name) || text(c.user_id) || "Customer",
      franchise: franchiseOf(c),
      dpId: text(c.dp_id),
      lat: num(c.latitude) ?? NaN,
      lng: num(c.longitude) ?? NaN,
    }))
    .filter((c) => Number.isFinite(c.lat) && Number.isFinite(c.lng));

  const dpById = new Map(dps.map((d) => [d.id, d]));

  interface DrawLine {
    points: Pt[];
    franchise: "GTPL" | "RADINET";
    meters: number;
    dashed: boolean;
    customer: boolean;
  }
  const lines: DrawLine[] = [];
  for (const route of data.cableRoutes) {
    const points = routePoints(route);
    if (points.length < 2) continue;
    lines.push({
      points,
      franchise: franchiseOf(route),
      meters: num(route.length_meters) ?? Math.round(lineLength(points)),
      dashed: false,
      customer: false,
    });
  }
  const customerRowById = new Map<string, Row>(data.customers.map((c) => [text(c.id), c]));
  for (const customer of customers) {
    const row: Row | undefined = customerRowById.get(customer.id);
    const drawn = row ? routePoints(row) : [];
    if (drawn.length >= 2) {
      lines.push({
        points: drawn,
        franchise: customer.franchise,
        meters: num(row?.route_length_meters) ?? Math.round(lineLength(drawn)),
        dashed: false,
        customer: true,
      });
    } else {
      const dp = dpById.get(customer.dpId);
      if (dp) {
        const straight: Pt[] = [dp, customer];
        lines.push({
          points: straight,
          franchise: customer.franchise,
          meters: Math.round(lineLength(straight)),
          dashed: true,
          customer: true,
        });
      }
    }
  }

  // ---- Jagah ka hisaab (coordinates -> page) ----
  const allPoints: Pt[] = [
    ...dps,
    ...towers,
    ...customers,
    ...lines.flatMap((l) => l.points),
  ];
  const drawX = MARGIN;
  const drawY = MARGIN + FOOTER_H;
  const drawW = PAGE_W - MARGIN * 2;
  const drawH = PAGE_H - MARGIN * 2 - HEADER_H - FOOTER_H;

  let project = (_p: Pt): [number, number] => [drawX + drawW / 2, drawY + drawH / 2];
  if (allPoints.length > 0) {
    const meanLat = allPoints.reduce((s, p) => s + p.lat, 0) / allPoints.length;
    const lngScale = Math.cos((meanLat * Math.PI) / 180) || 1;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of allPoints) {
      minX = Math.min(minX, p.lng * lngScale);
      maxX = Math.max(maxX, p.lng * lngScale);
      minY = Math.min(minY, p.lat);
      maxY = Math.max(maxY, p.lat);
    }
    // Ek hi point ho ya saare ek jagah hon to bhi drawing bane.
    if (maxX - minX < 0.0005) { minX -= 0.00025; maxX += 0.00025; }
    if (maxY - minY < 0.0005) { minY -= 0.00025; maxY += 0.00025; }
    const pad = 0.08;
    const spanX = (maxX - minX) * (1 + pad * 2);
    const spanY = (maxY - minY) * (1 + pad * 2);
    const scale = Math.min(drawW / spanX, drawH / spanY);
    const offsetX = drawX + (drawW - (maxX - minX) * scale) / 2;
    const offsetY = drawY + (drawH - (maxY - minY) * scale) / 2;
    project = (p: Pt): [number, number] => [
      offsetX + (p.lng * lngScale - minX) * scale,
      offsetY + (p.lat - minY) * scale,
    ];
  }

  // ---- Page banao ----
  color(COLORS.WHITE);
  rect(0, 0, PAGE_W, PAGE_H);
  label("Balaji Telecom - Fiber DP Map", MARGIN, PAGE_H - MARGIN - 6, 20, COLORS.INK, "left", true);
  label(`Map drawing - ${dateLabel} (offline ke liye)`, MARGIN, PAGE_H - MARGIN - 26, 10.5, COLORS.MUTED);

  // Rang samjhane wali patti (legend), upar daayein.
  const legend: [string, [number, number, number]][] = [
    ["GTPL", COLORS.GTPL],
    ["RADINET", COLORS.RADINET],
    ["Customer", COLORS.CUSTOMER],
  ];
  let legendX = PAGE_W - MARGIN;
  for (const [name, c] of [...legend].reverse()) {
    const w = textWidth(name, 10) + 34;
    legendX -= w;
    color(c);
    rect(legendX, PAGE_H - MARGIN - 14, 14, 4);
    label(name, legendX + 18, PAGE_H - MARGIN - 16, 10, COLORS.INK);
  }

  // Drawing wala dabba.
  color(COLORS.BG);
  rect(drawX, drawY, drawW, drawH);
  color(COLORS.FRAME, true);
  ops.push("1 w");
  rect(drawX, drawY, drawW, drawH, false, true);

  if (allPoints.length === 0) {
    label("Map par abhi koi DP, Tower ya Customer nahi hai.", PAGE_W / 2, PAGE_H / 2, 13, COLORS.MUTED, "center");
  }

  // Pehle lines, phir metre label, phir points — naam kabhi line ke peeche na chhupe.
  for (const l of lines) {
    color(COLORS[l.franchise], true);
    line(l.points.map(project), l.customer ? 1.4 : 2.2, l.dashed ? "4 3" : "");
  }
  for (const l of lines) {
    if (l.meters > 0) {
      const [cx, cy] = project(centrePoint(l.points));
      boxedLabel(`${Math.round(l.meters)}m`, cx, cy - 3, 8, COLORS.INK, true);
    }
  }

  // Customer: chhota aasmaani gola + naam.
  for (const customer of customers) {
    const [x, y] = project(customer);
    color(COLORS.CUSTOMER);
    color(COLORS.WHITE, true);
    ops.push("1.2 w");
    circle(x, y, 5, true, true);
    boxedLabel(customer.name, x, y + 9, 8, COLORS.INK);
  }
  // DP: franchise rang ka chaukor dabba + naam.
  for (const dp of dps) {
    const [x, y] = project(dp);
    color(COLORS[dp.franchise]);
    color(COLORS.WHITE, true);
    ops.push("1.4 w");
    rect(x - 7, y - 7, 14, 14, true, true);
    boxedLabel(dp.name, x, y - 19, 8.5, COLORS.INK, true);
  }
  // Tower: bada chaukor + naam upar.
  for (const tower of towers) {
    const [x, y] = project(tower);
    color(COLORS[tower.franchise]);
    color(COLORS.WHITE, true);
    ops.push("1.6 w");
    rect(x - 9, y - 9, 18, 18, true, true);
    color(COLORS.WHITE);
    circle(x, y + 2.5, 2.4);
    ops.push("1.4 w");
    color(COLORS.WHITE, true);
    line([[x, y + 2.5], [x - 4.5, y - 6]], 1.4);
    line([[x, y + 2.5], [x + 4.5, y - 6]], 1.4);
    boxedLabel(tower.name, x, y + 14, 9, COLORS.INK, true);
  }

  // Neeche ginti wali patti.
  const totalMeters = lines.reduce((s, l) => s + (l.meters > 0 ? l.meters : 0), 0);
  const totalLabel =
    totalMeters >= 1000
      ? `${(totalMeters / 1000).toFixed(2)} km`
      : `${Math.round(totalMeters)} meter`;
  label(
    `DP: ${dps.length}   Tower: ${towers.length}   Customer: ${customers.length}   Kul cable lambai: ${totalLabel}`,
    MARGIN,
    MARGIN + 6,
    11,
    COLORS.INK,
    "left",
    true
  );
  label("Balaji Telecom", PAGE_W - MARGIN, MARGIN + 6, 11, COLORS.MUTED, "right");

  return assemblePdf(ops.join("\n"));
}

function assemblePdf(content: string): Uint8Array {
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
      `/Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`;
  return new TextEncoder().encode(pdf);
}
