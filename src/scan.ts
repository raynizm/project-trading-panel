import type { Database } from "bun:sqlite";
import { fetchStocks } from "./avanza";
import { openDb, saveStocks } from "./db";
import type { StockFigures } from "./score";

export async function runScan(db: Database, fetch: () => Promise<StockFigures[]> = fetchStocks): Promise<number> {
  const stocks = await fetch(); // throws before any DB write, so old data survives a failed scan
  if (stocks.length === 0) throw new Error("Avanza returned 0 stocks; keeping existing data");
  saveStocks(db, stocks, new Date().toISOString());
  return stocks.length;
}

if (import.meta.main) {
  await Bun.$`mkdir -p data`;
  try {
    console.log(`Scanned ${await runScan(openDb("data/aurora.db"))} stocks.`);
  } catch (e) {
    console.error(`Scan failed: ${(e as Error).message}. Existing data kept.`);
    process.exit(1);
  }
}
