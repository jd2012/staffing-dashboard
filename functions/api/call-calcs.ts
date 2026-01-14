import { badRequest, computeCallCalcs, computeRollupRow, dateAddDays, json } from "./_utils";

export const onRequestGet: PagesFunction<{ DB: D1Database }> = async (ctx) => {
  const url = new URL(ctx.request.url);
  const start = url.searchParams.get("start"); // YYYY-MM-DD
  const daysRaw = url.searchParams.get("days") || "12";
  const days = Math.max(1, Math.min(30, Number(daysRaw)));

  if (!start || !/^\d{4}-\d{2}-\d{2}$/.test(start)) {
    return badRequest("Provide start=YYYY-MM-DD");
  }

  const end = dateAddDays(start, days - 1);

  // Re-use rollup endpoint logic by querying directly here (keeps this standalone)
  const db = ctx.env.DB;

  const invRes = await db.prepare(
    `SELECT date, product, count, warn, max FROM inventory
     WHERE date >= ? AND date <= ?`
  ).bind(start, end).all();

  const instRes = await db.prepare(
    `SELECT date, product, count FROM instructors
     WHERE date >= ? AND date <= ?`
  ).bind(start, end).all();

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

  // Build minimal rollup rows for the date range
  const rollups = [];
  for (let i = 0; i < days; i++) {
    const d = dateAddDays(start, i);
    rollups.push(computeRollupRow(d, invByDate.get(d) || new Map(), instByDate.get(d) || new Map(), invAllSumByDate.get(d) || 0));
  }

  return json({
    ok: true,
    start,
    end,
    rows: computeCallCalcs(rollups),
  });
};
