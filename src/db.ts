import { Database } from "bun:sqlite";
import type { Candle } from "./avanza";
import type { StockFigures } from "./score";

export function openDb(path: string): Database {
  const db = new Database(path, { create: true });
  db.run(`CREATE TABLE IF NOT EXISTS stocks (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, ticker TEXT NOT NULL,
    price REAL, pe REAL, pb REAL, dividend_yield REAL,
    change_1d REAL, change_3m REAL, change_6m REAL, change_1y REAL, sma200_distance REAL,
    scanned_at TEXT NOT NULL
  )`);
  // shortcut: ad-hoc migration for DBs created before change_1d existed; add a real migration scheme if more columns follow
  if (
    !db
      .query("PRAGMA table_info(stocks)")
      .all()
      .some((c: any) => c.name === "change_1d")
  ) {
    db.run("ALTER TABLE stocks ADD COLUMN change_1d REAL");
  }
  if (
    !db
      .query("PRAGMA table_info(stocks)")
      .all()
      .some((c: any) => c.name === "price")
  ) {
    db.run("ALTER TABLE stocks ADD COLUMN price REAL");
  }
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, cash REAL NOT NULL
  )`);
  db.run("CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id))");
  // One row per purchase; stock name/ticker are copied so a position survives the stock leaving the weekly scan.
  db.run(`CREATE TABLE IF NOT EXISTS lots (
    id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), stock_id TEXT NOT NULL,
    name TEXT NOT NULL, ticker TEXT NOT NULL, shares INTEGER NOT NULL, price REAL NOT NULL, bought_at TEXT NOT NULL
  )`);
  // Append-only: one row per stock per scan, never deleted, so backtests can replay what the figures were at the time.
  db.run(`CREATE TABLE IF NOT EXISTS stock_history (
    id TEXT NOT NULL, scanned_at TEXT NOT NULL, name TEXT NOT NULL, ticker TEXT NOT NULL,
    price REAL, pe REAL, pb REAL, dividend_yield REAL,
    change_1d REAL, change_3m REAL, change_6m REAL, change_1y REAL, sma200_distance REAL,
    PRIMARY KEY (id, scanned_at)
  )`);
  // Every candle ever fetched. Overlapping fetches (e.g. 1y and 5y, both daily) collapse onto the same row.
  db.run(`CREATE TABLE IF NOT EXISTS candles (
    stock_id TEXT NOT NULL, resolution TEXT NOT NULL, t INTEGER NOT NULL,
    open REAL, high REAL, low REAL, close REAL NOT NULL, volume REAL,
    PRIMARY KEY (stock_id, resolution, t)
  )`);
  // Append-only raw Avanza responses (owners, news, reports, sectors) so backtests can replay them.
  db.run(`CREATE TABLE IF NOT EXISTS avanza_raw (
    stock_id TEXT NOT NULL, kind TEXT NOT NULL, fetched_at TEXT NOT NULL, body TEXT NOT NULL,
    PRIMARY KEY (stock_id, kind, fetched_at)
  )`);
  db.run(`CREATE TABLE IF NOT EXISTS news_sentiment (
    stock_id TEXT NOT NULL, key TEXT NOT NULL, sentiment TEXT NOT NULL, classified_at TEXT NOT NULL,
    PRIMARY KEY (stock_id, key)
  )`);
  return db;
}

export function latestRaw(db: Database, stockId: string, kind: string): unknown {
  const r = db.query("SELECT body FROM avanza_raw WHERE stock_id = ? AND kind = ? ORDER BY fetched_at DESC LIMIT 1").get(stockId, kind) as {
    body: string;
  } | null;
  return r ? JSON.parse(r.body) : null;
}

export function saveRaw(db: Database, stockId: string, raw: Record<string, unknown>, at = new Date().toISOString()): void {
  const insert = db.prepare("INSERT OR IGNORE INTO avanza_raw VALUES ($id,$kind,$at,$body)");
  for (const [kind, body] of Object.entries(raw)) if (body) insert.run({ $id: stockId, $kind: kind, $at: at, $body: JSON.stringify(body) });
}

export function saveCandles(db: Database, stockId: string, resolution: string, candles: Candle[]): void {
  const insert = db.prepare("INSERT OR REPLACE INTO candles VALUES ($id,$res,$t,$o,$h,$l,$c,$v)"); // replace: latest candle of a period may have been partial
  db.transaction(() => {
    for (const c of candles) insert.run({ $id: stockId, $res: resolution, $t: c.t, $o: c.open, $h: c.high, $l: c.low, $c: c.close, $v: c.volume });
  })();
}

// Full snapshot: replaces every row in one transaction, so a failed save keeps old data.
export function saveStocks(db: Database, stocks: StockFigures[], scannedAt: string): void {
  const insert = db.prepare(
    `INSERT INTO stocks (id,name,ticker,price,pe,pb,dividend_yield,change_1d,change_3m,change_6m,change_1y,sma200_distance,scanned_at)
     VALUES ($id,$name,$ticker,$price,$pe,$pb,$dy,$c0,$c3,$c6,$c1,$sma,$at)`,
  );
  const history = db.prepare(
    `INSERT INTO stock_history (id,scanned_at,name,ticker,price,pe,pb,dividend_yield,change_1d,change_3m,change_6m,change_1y,sma200_distance)
     VALUES ($id,$at,$name,$ticker,$price,$pe,$pb,$dy,$c0,$c3,$c6,$c1,$sma)`,
  );
  db.transaction(() => {
    db.run("DELETE FROM stocks");
    for (const s of stocks) {
      history.run({
        $id: s.id,
        $at: scannedAt,
        $name: s.name,
        $ticker: s.ticker,
        $price: s.price,
        $pe: s.pe,
        $pb: s.pb,
        $dy: s.dividendYield,
        $c0: s.change1d,
        $c3: s.change3m,
        $c6: s.change6m,
        $c1: s.change1y,
        $sma: s.sma200Distance,
      });
      insert.run({
        $id: s.id,
        $name: s.name,
        $ticker: s.ticker,
        $price: s.price,
        $pe: s.pe,
        $pb: s.pb,
        $dy: s.dividendYield,
        $c0: s.change1d,
        $c3: s.change3m,
        $c6: s.change6m,
        $c1: s.change1y,
        $sma: s.sma200Distance,
        $at: scannedAt,
      });
    }
  })();
}

export function loadStocks(db: Database): { figures: StockFigures; scannedAt: string }[] {
  const rows = db.query("SELECT * FROM stocks").all() as any[];
  return rows.map((r) => ({
    scannedAt: r.scanned_at,
    figures: {
      id: r.id,
      name: r.name,
      ticker: r.ticker,
      price: r.price,
      pe: r.pe,
      pb: r.pb,
      dividendYield: r.dividend_yield,
      change1d: r.change_1d,
      change3m: r.change_3m,
      change6m: r.change_6m,
      change1y: r.change_1y,
      sma200Distance: r.sma200_distance,
    },
  }));
}
