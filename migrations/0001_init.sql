-- D1 schema for Staffing Dashboard

CREATE TABLE IF NOT EXISTS inventory (
  date TEXT NOT NULL,         -- YYYY-MM-DD
  product TEXT NOT NULL,      -- e.g. Y3 AM Kids
  count INTEGER NOT NULL,
  warn INTEGER,
  max INTEGER,
  source_file TEXT,
  updated_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (date, product)
);

CREATE TABLE IF NOT EXISTS instructors (
  date TEXT NOT NULL,         -- YYYY-MM-DD
  product TEXT NOT NULL,      -- e.g. Y3 AM Inst
  count INTEGER NOT NULL,
  source_file TEXT,
  updated_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (date, product)
);

CREATE TABLE IF NOT EXISTS uploads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,         -- inventory | instructors
  filename TEXT NOT NULL,
  rows INTEGER NOT NULL,
  unknown_products INTEGER NOT NULL DEFAULT 0,
  uploaded_at TEXT DEFAULT (datetime('now'))
);
