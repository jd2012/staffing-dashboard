import { badRequest, json, computeRollupRow, dateAddDays } from "./_utils";
import { ROLLUP_PRODUCTS } from "./_config";

export const onRequestGet: PagesFunction<{ DB: D1Database }> = async (ctx) => {
  const url = new URL(ctx.request.url);
  const start = url.searchParams.get("start"); // YYYY-MM-DD
  const daysRaw = url.searchParams.get("days") || "14";
  const days = Math.max(1, Math.min(180, Number(daysRaw)));

  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) {
    return badRequest("Provide start=YYYY-MM-DD");
  }

  const end = dateAddDays(start, days - 1);

  const db = ctx.env.DB;

  // Fetch inventory rows for date range
  const invRes = await db.prepare(
    `SELECT date, product, count, warn, max FROM inventory
     WHERE date >= ? AND date <= ?`
  ).bind(start, end).all();

  // Fetch instructors rows for date range
  const instRes = await db.prepare(
    `SELECT date, product, count FROM instructors
     WHERE date >= ? AND date <= ?`
  ).bind(start, end).all();

  // Build maps keyed by date
  const invByDate = new Map<string, Map<string, {count:number;warn:number|null;max:number|null}>>();
  const invAllSumByDate = new Map<string, number>();

  for (const row of invRes.results as any[]) {
    const date = row.date as string;
    const product = row.product as string;
    const count = Number(row.count) || 0;
    const warn = row.warn === null || row.warn === undefined ? null : Number(row.warn);
    const max = row.max === null || row.max === undefined ? null : Number(row.max);

    if (!invByDate.has(date)) invByDate.set(date, new Map());
    invByDate.get(date)!.set(product, { count, warn, max });
    invAllSumByDate.set(date, (invAllSumByDate.get(date) || 0) + count);
  }

  const instByDate = new Map<string, Map<string, number>>();
  for (const row of instRes.results as any[]) {
    const date = row.date as string;
    const product = row.product as string;
    const count = Number(row.count) || 0;
    if (!instByDate.has(date)) instByDate.set(date, new Map());
    instByDate.get(date)!.set(product, count);
  }

  const out = [];
  for (let i = 0; i < days; i++) {
    const d = dateAddDays(start, i);
    const invMap = invByDate.get(d) || new Map();
    const instMap = instByDate.get(d) || new Map();
    const invAll = invAllSumByDate.get(d) || 0;

    out.push(computeRollupRow(d, invMap, instMap, invAll));
  }

  return json({
    ok: true,
    start,
    end,
    products: ROLLUP_PRODUCTS,
    rows: out,
  });
};
