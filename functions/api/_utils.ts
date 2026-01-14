import { PRODUCT_MAP, RATIOS, ROLLUP_PRODUCTS } from "./_config";

export type InventoryRow = {
  date: string;          // YYYY-MM-DD
  product: string;       // abbrev (mapped)
  count: number;
  warn?: number | null;
  max?: number | null;
};

export type InstructorRow = {
  date: string;          // YYYY-MM-DD
  product: string;       // abbrev (mapped)
  count: number;
};

export function json(data: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    headers: { "content-type": "application/json; charset=utf-8", ...(init.headers || {}) },
    ...init,
  });
}

export function badRequest(message: string, extra: Record<string, unknown> = {}) {
  return json({ ok: false, error: message, ...extra }, { status: 400 });
}

export function parseDateToYMD(raw: string): string | null {
  if (!raw) return null;

  // Accept:
  // - 2025-12-05
  // - 12/5/2025
  // - 2025-12-05T00:00:00Z
  const s = raw.trim();

  // ISO date
  const iso = s.match(/^\d{4}-\d{2}-\d{2}/);
  if (iso) return iso[0];

  // US date
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (us) {
    const mm = us[1].padStart(2, "0");
    const dd = us[2].padStart(2, "0");
    const yyyy = us[3];
    return `${yyyy}-${mm}-${dd}`;
  }

  // Last attempt: Date.parse
  const t = Date.parse(s);
  if (!Number.isFinite(t)) return null;
  const d = new Date(t);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

// Lightweight CSV parser that handles commas inside quotes.
// Assumes first row is headers.
export function parseCSV(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n").filter(l => l.trim().length > 0);

  const parseLine = (line: string): string[] => {
    const out: string[] = [];
    let cur = "";
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const ch = line[i];

      if (ch === '"' ) {
        // Double quotes inside quoted field
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
        continue;
      }

      if (ch === "," && !inQuotes) {
        out.push(cur);
        cur = "";
        continue;
      }

      cur += ch;
    }
    out.push(cur);
    return out.map(v => v.trim());
  };

  const headers = parseLine(lines[0]).map(h => h.trim());
  const rows: Record<string, string>[] = [];

  for (const line of lines.slice(1)) {
    const values = parseLine(line);
    if (values.every(v => v === "")) continue;

    const row: Record<string, string> = {};
    for (let i = 0; i < headers.length; i++) row[headers[i]] = values[i] ?? "";
    rows.push(row);
  }

  return { headers, rows };
}

export function normalizeHeaderKey(k: string) {
  return k.trim().toLowerCase().replace(/\s+/g, "_");
}

export function mapProduct(raw: string): { product: string; known: boolean } {
  const s = (raw || "").trim();
  if (!s) return { product: s, known: false };

  // If it already looks like an abbrev we use internally, keep it.
  if (ROLLUP_PRODUCTS.kids.includes(s) || ROLLUP_PRODUCTS.inst.includes(s)) return { product: s, known: true };

  const mapped = PRODUCT_MAP[s];
  if (mapped) return { product: mapped, known: true };

  return { product: s, known: false };
}

export function parseInventoryQuantity(raw: string): { count: number; warn: number | null; max: number | null } | null {
  if (!raw) return null;
  // Expected pattern: "0 | 12 | 12" (spaces optional)
  const parts = raw.split("|").map(p => p.trim()).filter(Boolean);
  if (parts.length === 1) {
    const n = Number(parts[0]);
    if (!Number.isFinite(n)) return null;
    return { count: Math.trunc(n), warn: null, max: null };
  }
  if (parts.length >= 3) {
    const c = Number(parts[0]);
    const w = Number(parts[1]);
    const m = Number(parts[2]);
    if (![c, w, m].every(Number.isFinite)) return null;
    return { count: Math.trunc(c), warn: Math.trunc(w), max: Math.trunc(m) };
  }
  return null;
}

export function roundup(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.ceil(x);
}

export type RollupRow = {
  date: string;
  day: string;
  kids: Record<string, number>;
  inst: Record<string, number>;
  totals: {
    skiKids: number;
    sbKids: number;
    skiInst: number;
    sbInst: number;
    inventoryTotal: number;
    inventoryTotalAll: number;
    inventoryTotalMatches: boolean;
    instructorTotal: number;

    targetSki: number;
    targetSB: number;
    skiScheduledRatio: number;     // actual/target
    sbScheduledRatio: number;

    skiUtilization: number;        // target/actual
    sbUtilization: number;

    targetSkiMax: number;
    targetSBMax: number;
    pctOfSkiMax: number;
    pctOfSBMax: number;

    currentRatioSki: number;       // kids/actual
    targetRatioSki: number;        // kids/target
    currentRatioSB: number;
    targetRatioSB: number;

    skiLOB: number;                // actual - target
    sbLOB: number;

    y5Total: number;
    ygTotal: number;
    lunchInst: number;
  };
};

export function computeRollupRow(date: string, invByProd: Map<string, {count:number;warn:number|null;max:number|null}>, instByProd: Map<string, number>, invAllSum: number): RollupRow {
  const d = new Date(date + "T00:00:00Z");
  const day = d.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });

  const kids: Record<string, number> = {};
  for (const p of ROLLUP_PRODUCTS.kids) kids[p] = invByProd.get(p)?.count ?? 0;

  const inst: Record<string, number> = {};
  for (const p of ROLLUP_PRODUCTS.inst) inst[p] = instByProd.get(p) ?? 0;

  const skiKids = kids["Y3 AM Kids"] + kids["Y5 Ski Kids"] + kids["YG Ski Kids"];
  const sbKids = kids["Y5 SB Kids"] + kids["YG SB Kids"];
  const skiInst = inst["Y3 AM Inst"] + inst["Y5 Ski Inst"] + inst["YG Ski Inst"];
  const sbInst = inst["Y5 SB Inst"] + inst["YG SB Inst"];
  const inventoryTotal = kids["Y3 AM Kids"] + kids["Y3 PM Kids"] + kids["Y5 Ski Kids"] + kids["Y5 SB Kids"] + kids["YG Ski Kids"] + kids["YG SB Kids"];
  const instructorTotal = Object.values(inst).reduce((a,b)=>a+b,0);

  const targetSki = roundup(kids["Y3 AM Kids"] / RATIOS.Y3_AM) + roundup(kids["Y5 Ski Kids"] / RATIOS.Y5) + roundup(kids["YG Ski Kids"] / RATIOS.YG) + 1;
  const targetSB  = roundup(kids["Y5 SB Kids"] / RATIOS.Y5) + roundup(kids["YG SB Kids"] / RATIOS.YG) + 1;

  const skiScheduledRatio = targetSki > 0 ? (skiInst / targetSki) : 0;
  const sbScheduledRatio  = targetSB  > 0 ? (sbInst  / targetSB ) : 0;

  const skiUtilization = skiInst > 0 ? (targetSki / skiInst) : 0;
  const sbUtilization  = sbInst  > 0 ? (targetSB  / sbInst ) : 0;

  const maxY3 = invByProd.get("Y3 AM Kids")?.max ?? 0;
  const maxY5Ski = invByProd.get("Y5 Ski Kids")?.max ?? 0;
  const maxYGSki = invByProd.get("YG Ski Kids")?.max ?? 0;
  const maxY5SB = invByProd.get("Y5 SB Kids")?.max ?? 0;
  const maxYGSB = invByProd.get("YG SB Kids")?.max ?? 0;

  const targetSkiMax = roundup(maxY3 / RATIOS.Y3_AM) + roundup(maxY5Ski / RATIOS.Y5) + roundup(maxYGSki / RATIOS.YG) + 1;
  const targetSBMax  = roundup(maxY5SB / RATIOS.Y5) + roundup(maxYGSB / RATIOS.YG) + 1;

  const pctOfSkiMax = targetSkiMax > 0 ? (targetSki / targetSkiMax) : 0;
  const pctOfSBMax  = targetSBMax  > 0 ? (targetSB  / targetSBMax ) : 0;

  const currentRatioSki = skiInst > 0 ? (skiKids / skiInst) : 0;
  const targetRatioSki  = targetSki > 0 ? (skiKids / targetSki) : 0;
  const currentRatioSB  = sbInst > 0 ? (sbKids / sbInst) : 0;
  const targetRatioSB   = targetSB > 0 ? (sbKids / targetSB) : 0;

  const skiLOB = skiInst - targetSki;
  const sbLOB  = sbInst - targetSB;

  const y5Total = kids["Y5 Ski Kids"] + kids["Y5 SB Kids"];
  const ygTotal = kids["YG Ski Kids"] + kids["YG SB Kids"];
  const lunchInst = targetSki + targetSB + 6;

  return {
    date,
    day,
    kids,
    inst,
    totals: {
      skiKids, sbKids, skiInst, sbInst,
      inventoryTotal,
      inventoryTotalAll: invAllSum,
      inventoryTotalMatches: inventoryTotal === invAllSum,
      instructorTotal,

      targetSki, targetSB,
      skiScheduledRatio, sbScheduledRatio,
      skiUtilization, sbUtilization,

      targetSkiMax, targetSBMax,
      pctOfSkiMax, pctOfSBMax,

      currentRatioSki, targetRatioSki,
      currentRatioSB, targetRatioSB,

      skiLOB, sbLOB,
      y5Total, ygTotal,
      lunchInst,
    }
  };
}

export type CallCalcsRow = {
  date: string;
  y3Sold: number;
  y3Staff: number;
  y3LOB: number;
  y5SoldSki: number;
  y5StaffSki: number;
  y5LOB: number;
  ygSoldSki: number;
  ygStaffSki: number;
  ygLOB: number;

  y5SoldSB: number;
  y5StaffSB: number;
  y5LOBSB: number;
  ygSoldSB: number;
  ygStaffSB: number;
  ygLOBSB: number;
};

export function computeCallCalcs(rollups: RollupRow[]): CallCalcsRow[] {
  return rollups.map(r => {
    const y3Sold = r.kids["Y3 AM Kids"] ?? 0;
    const y3Staff = r.inst["Y3 AM Inst"] ?? 0;
    const y3LOB = y3Staff - roundup(y3Sold / RATIOS.Y3_AM);

    const y5SoldSki = r.kids["Y5 Ski Kids"] ?? 0;
    const y5StaffSki = r.inst["Y5 Ski Inst"] ?? 0;
    const y5LOB = y5StaffSki - roundup((y5SoldSki / RATIOS.Y5) + 2);

    const ygSoldSki = r.kids["YG Ski Kids"] ?? 0;
    const ygStaffSki = r.inst["YG Ski Inst"] ?? 0;
    const ygLOB = ygStaffSki - roundup(ygSoldSki / RATIOS.YG);

    const y5SoldSB = r.kids["Y5 SB Kids"] ?? 0;
    const y5StaffSB = r.inst["Y5 SB Inst"] ?? 0;
    const y5LOBSB = y5StaffSB - roundup((y5SoldSB / RATIOS.Y5) + 1);

    const ygSoldSB = r.kids["YG SB Kids"] ?? 0;
    const ygStaffSB = r.inst["YG SB Inst"] ?? 0;
    const ygLOBSB = ygStaffSB - roundup(ygSoldSB / RATIOS.YG);

    return {
      date: r.date,
      y3Sold, y3Staff, y3LOB,
      y5SoldSki, y5StaffSki, y5LOB,
      ygSoldSki, ygStaffSki, ygLOB,
      y5SoldSB, y5StaffSB, y5LOBSB,
      ygSoldSB, ygStaffSB, ygLOBSB,
    };
  });
}

export function dateAddDays(ymd: string, days: number): string {
  const d = new Date(ymd + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
