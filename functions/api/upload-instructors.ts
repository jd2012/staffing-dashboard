import { badRequest, json, mapProduct, normalizeHeaderKey, parseCSV, parseDateToYMD } from "./_utils";

export const onRequestPost: PagesFunction<{ DB: D1Database }> = async (ctx) => {
  const req = ctx.request;
  const ct = req.headers.get("content-type") || "";
  if (!ct.includes("multipart/form-data")) return badRequest("Expected multipart/form-data with a file field named 'file'.");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return badRequest("Missing file. Use form field name: file");

  const text = await file.text();
  const { headers, rows } = parseCSV(text);

  const headerMap: Record<string, string> = {};
  for (const h of headers) headerMap[normalizeHeaderKey(h)] = h;

  const dateKey =
  headerMap["productdate"] ||
  headerMap["product_date"] ||
  headerMap["date"] ||
  headerMap["lesson_date"] ||
  headerMap["inventory_date"];

const productKey =
  headerMap["product"] ||
  headerMap["product_name"] ||
  headerMap["program"] ||
  headerMap["inventory_pool"] ||
  headerMap["pool"];

const countKey =
  headerMap["instructorcount"] ||
  headerMap["instructor_count"] ||
  headerMap["count"] ||
  headerMap["qty"] ||
  headerMap["quantity"];


  if (!dateKey || !productKey || !countKey) {
    return badRequest("Could not detect required columns.", { detected_headers: headers });
  }

  const agg = new Map<string, { date: string; product: string; count: number; known: boolean }>();
  const unknown = new Set<string>();

  for (const r of rows) {
    const ymd = parseDateToYMD(r[dateKey] || "");
    if (!ymd) continue;

    const rawProduct = r[productKey] || "";
    const { product, known } = mapProduct(rawProduct);
    if (!known) unknown.add(rawProduct);

    const n = Number((r[countKey] || "").trim());
    if (!Number.isFinite(n)) continue;

    const key = `${ymd}__${product}`;
    agg.set(key, { date: ymd, product, count: Math.trunc(n), known });
  }

  const db = ctx.env.DB;
  let upserts = 0;

  for (const row of agg.values()) {
    await db.prepare(
      `INSERT INTO instructors (date, product, count, source_file)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(date, product) DO UPDATE SET
         count=excluded.count,
         source_file=excluded.source_file,
         updated_at=datetime('now')`
    ).bind(row.date, row.product, row.count, file.name).run();
    upserts++;
  }

  await db.prepare(
    `INSERT INTO uploads (type, filename, rows, unknown_products)
     VALUES ('instructors', ?, ?, ?)`
  ).bind(file.name, upserts, unknown.size).run();

  return json({
    ok: true,
    type: "instructors",
    filename: file.name,
    rows_upserted: upserts,
    unknown_products: Array.from(unknown).sort(),
  });
};
