import { expect, test } from "bun:test";
import { loadStocks, openDb, saveStocks } from "./db";
import { runScan } from "./scan";
import type { StockFigures } from "./score";
import { scoredRows } from "./server";

const mk = (id: string, o: Partial<StockFigures> = {}): StockFigures => ({
  id,
  name: `Name ${id}`,
  ticker: `T${id}`,
  price: 100,
  pe: 8,
  pb: 1,
  dividendYield: 0.05,
  change1d: 0.01,
  change3m: 0.15,
  change6m: 0.25,
  change1y: 0.4,
  sma200Distance: 0.15,
  ...o,
});

test("runScan saves what was fetched and returns the count", async () => {
  const db = openDb(":memory:");
  const n = await runScan(db, async () => [mk("1"), mk("2"), mk("3")]);
  expect(n).toBe(3);
  expect(loadStocks(db).length).toBe(3);
});

test("failed fetch rejects and leaves previously saved data intact", async () => {
  const db = openDb(":memory:");
  saveStocks(db, [mk("1")], "old");
  await expect(
    runScan(db, async () => {
      throw new Error("HTTP 429");
    }),
  ).rejects.toThrow("HTTP 429");
  expect(loadStocks(db).map((r) => r.scannedAt)).toEqual(["old"]);
});

test("scoredRows on empty db", () => {
  expect(scoredRows(openDb(":memory:"))).toEqual({ rows: [], lastScanned: null });
});

test("scoredRows returns label, score, confidence and reasons", () => {
  const db = openDb(":memory:");
  saveStocks(db, [mk("1")], "2026-11-02T10:00:00Z");
  const { rows, lastScanned } = scoredRows(db);
  expect(lastScanned).toBe("2026-11-02T10:00:00Z");
  expect(rows[0]).toMatchObject({ id: "1", name: "Name 1", ticker: "T1", label: "buy", confidence: 1 });
  expect(rows[0]!.reasons.length).toBeGreaterThan(0);
});

test("empty fetch result is rejected and keeps previous data", async () => {
  const db = openDb(":memory:");
  saveStocks(db, [mk("1")], "old");
  await expect(runScan(db, async () => [])).rejects.toThrow(/0 stocks/);
  expect(loadStocks(db).length).toBe(1);
});

test("scoredRows exposes today's change", () => {
  const db = openDb(":memory:");
  saveStocks(db, [mk("1", { change1d: -0.03 })], "x");
  expect(scoredRows(db).rows[0]!.change1d).toBe(-0.03);
});

test("scoredRows exposes all figures for the detail page", () => {
  const db = openDb(":memory:");
  saveStocks(db, [mk("1")], "x");
  expect(scoredRows(db).rows[0]).toMatchObject({ pe: 8, pb: 1, dividendYield: 0.05, change3m: 0.15, change6m: 0.25, change1y: 0.4, sma200Distance: 0.15 });
});
