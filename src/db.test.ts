import { expect, test } from "bun:test";
import { loadStocks, openDb, saveCandles, saveRaw, saveStocks } from "./db";
import type { StockFigures } from "./score";

const mk = (id: string, o: Partial<StockFigures> = {}): StockFigures => ({
  id,
  name: `Name ${id}`,
  ticker: `T${id}`,
  price: 100,
  pe: 10,
  pb: 1.5,
  dividendYield: 0.03,
  change1d: 0.01,
  change3m: 0.1,
  change6m: 0.2,
  change1y: 0.3,
  sma200Distance: 0.05,
  ...o,
});

test("round trip keeps nulls as null", () => {
  const db = openDb(":memory:");
  saveStocks(db, [mk("1", { pe: null, sma200Distance: null })], "2026-11-02T10:00:00Z");
  const [row] = loadStocks(db);
  expect(row!.figures.pe).toBeNull();
  expect(row!.figures.sma200Distance).toBeNull();
  expect(row!.figures.pb).toBe(1.5);
  expect(row!.scannedAt).toBe("2026-11-02T10:00:00Z");
});

test("saving twice replaces rather than duplicates", () => {
  const db = openDb(":memory:");
  saveStocks(db, [mk("1"), mk("2")], "a");
  saveStocks(db, [mk("1", { pe: 99 })], "b");
  const rows = loadStocks(db);
  expect(rows.length).toBe(1);
  expect(rows[0]!.figures.pe).toBe(99);
});

test("a failing save leaves previous data intact", () => {
  const db = openDb(":memory:");
  saveStocks(db, [mk("1")], "a");
  expect(() => saveStocks(db, [mk("2"), mk("2")], "b")).toThrow(); // duplicate id
  const rows = loadStocks(db);
  expect(rows.map((r) => r.figures.id)).toEqual(["1"]);
});

test("empty db loads empty list", () => {
  expect(loadStocks(openDb(":memory:"))).toEqual([]);
});

test("history keeps every scan; candles upsert by (stock, resolution, t)", () => {
  const db = openDb(":memory:");
  saveStocks(db, [mk("1", { price: 1 })], "a");
  saveStocks(db, [mk("1", { price: 2 })], "b");
  expect(db.query("SELECT price FROM stock_history ORDER BY scanned_at").all()).toEqual([{ price: 1 }, { price: 2 }]);
  const c = (close: number) => ({ t: 5, open: 1, high: 3, low: 0.5, close, volume: 10 });
  saveCandles(db, "1", "day", [c(1)]);
  saveCandles(db, "1", "day", [c(2)]);
  saveCandles(db, "1", "week", [c(2)]);
  expect(db.query("SELECT resolution, close FROM candles ORDER BY resolution").all()).toEqual([
    { resolution: "day", close: 2 },
    { resolution: "week", close: 2 },
  ]);
});

test("saveRaw appends one row per kind per fetch and skips null bodies", () => {
  const db = openDb(":memory:");
  saveRaw(db, "1", { guide: { a: 1 }, news: null }, "t1");
  saveRaw(db, "1", { guide: { a: 2 } }, "t2");
  expect(db.query("SELECT kind, fetched_at FROM avanza_raw ORDER BY fetched_at").all()).toEqual([
    { kind: "guide", fetched_at: "t1" },
    { kind: "guide", fetched_at: "t2" },
  ]);
});
