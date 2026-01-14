# Staffing Dashboard (Cloudflare Pages + Functions + D1)

This is a mobile-friendly dashboard that replicates the **DailyRollup** and **DailyCallCalcs** logic from your Excel workbook.

## What it does
- Upload **Inventory** CSV (RPOS export format with `InventoryQuantity` like `count | warn | max`)
- Upload **Instructor** CSV (export of the InstructorData sheet, or any CSV with date/product/count)
- View:
  - Daily Rollup cards/table
  - Daily Call Calcs “sanity check” (next 12 days)

## Cloudflare setup

### 1) Create a D1 database
```bash
wrangler d1 create staffing_db
```
Copy the returned `database_id`.

### 2) Configure bindings
Edit `wrangler.toml` and set:
- `database_name`
- `database_id`

### 3) Apply schema
```bash
wrangler d1 execute staffing_db --file=./migrations/0001_init.sql
```

### 4) Run locally
```bash
npm i
npm run dev
```

### 5) Deploy (Pages)
- Push this repo to GitHub.
- In Cloudflare Dashboard → **Pages** → Create a project from GitHub.
- Build command: *(none)*  
- Build output directory: `public`
- Functions directory: `functions`
- Add the D1 binding named `DB` in Pages project settings (or deploy via wrangler).

### 6) Custom domain
In Pages → Custom domains, add: `staffing.jd2012.work`.

## CSV formats

### Inventory (RPOS export)
Expected headers (case-insensitive):
- `Inventory_Date`
- `Inventory_Pool` (product name)
- `InventoryQuantity` (example: `0 | 12 | 12`)

### Instructor
Accepted headers include any of:
- `ProductDate` / `date`
- `Product` / `Inventory_Pool`
- `InstructorCount` / `count` / `qty`

## Notes
- Product renaming is driven by `PRODUCT_MAP` in `functions/api/_config.ts`.
- Ratios are set in the same file:
  - Y3 AM ratio: 2.5
  - Y5 ratio: 3.5
  - YG ratio: 6.0
