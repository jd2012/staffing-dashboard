import { badRequest, json, mapProduct, parseCSV, parseDateToYMD, parseInventoryQuantity, normalizeHeaderKey } from "./_utils";

export const onRequestPost: PagesFunction<{ DB: D1Database }> = async (ctx) => {
  const req = ctx.request;
  const ct = req.headers.get("content-type") || "";
  if (!ct.includes("multipart/form-data")) return badRequest("Expected multipart/form-data with a file field named 'file'.");

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return badRequest("Missing file. Use form field name: file");

  const text = await file.text();
  const { headers, rows } = parseCSV(text);

  // map headers -> keys
  const headerMap: Record<string, string> = {};
  for (const h of headers) headerMap[normalizeHeaderKey(h)] = h;

  const dateKey = headerMap["inventory_date"] || headerMap["date"] || headerMap["productdate"];
  const poolKey = headerMap["inventory_pool"] || headerMap["product"] || headerMap["pool"];
  const qtyKey  = headerMap["inventoryquantity"] || headerMap["quantity"] || headerMap["qty"] || headerMap["count"];

  if (!dateKey || !poolKey || !qtyKey) {
    return badRequest("Could not detect required columns.", { detected_headers: headers });
  }

  const agg = new Map<string, { date: string; product: string; count: number; warn: number | null; max: number | null; known: boolean }>();
  const unknown = new Set<string>();

  for (const r of rows) {
    const ymd = parseDateToYMD(r[dateKey] || "");
    if (!ymd) continue;

    const rawProduct = r[poolKey] || "";
    const { product, known } = mapProduct(rawProduct);
    if (!known) unknown.add(rawProduct);

    const qty = parseInventoryQuantity(r[qtyKey] || "");
    if (!qty) continue;

    const key = `${ymd}__${product}`;
    agg.set(key, { date: ymd, product, count: qty.count, warn: qty.warn, max: qty.max, known });
  }

  const db = ctx.env.DB;
  let upserts = 0;
  for (const row of agg.values()) {
    await db.prepare(
      `INSERT INTO inventory (date, product, count, warn, max, source_file)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(date, product) DO UPDATE SET
         count=excluded.count,
         warn=COALESCE(excluded.warn, inventory.warn),
         max=COALESCE(excluded.max, inventory.max),
         source_file=excluded.source_file,
         updated_at=datetime('now')`
    ).bind(row.date, row.product, row.count, row.warn, row.max, file.name).run();
    upserts++;
  }

  await db.prepare(
    `INSERT INTO uploads (type, filename, rows, unknown_products)
     VALUES ('inventory', ?, ?, ?)`
  ).bind(file.name, upserts, unknown.size).run();

  return json({
    ok: true,
    type: "inventory",
    filename: file.name,
    rows_upserted: upserts,
    unknown_products: Array.from(unknown).sort(),
  });
};
