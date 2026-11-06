# Stock Screener Design

Date: 2026-11-02

## Purpose

A personal tool, run locally by one user, that scans Swedish listed stocks (Large, Mid and Small Cap) on avanza.se, scores them with transparent rules, and labels each buy, hold or sell. The output is a list to research further, not financial advice.

## Decisions

- Audience: personal screener, single user, local only.
- Data source: Avanza's own (undocumented) endpoints. This may conflict with Avanza's terms and can break without notice. Mitigation: all Avanza access lives in one module, requests are rate-limited and cached, and the scan is run manually.
- Analysis: rule-based scoring with reasons shown per stock. No LLM.
- Output: local web page.
- Architecture: scan job writes to SQLite, web server reads from it.

## Components

- `src/avanza.ts`: the only module that talks to Avanza. Lists Swedish stocks, fetches key figures and price history per stock. Rate limiting and retries. Parsers are tested against saved sample responses.
- `src/db.ts`: `bun:sqlite` schema. `stocks` table (latest figures) and `prices` table (history).
- `src/score.ts`: pure function from a stock's figures to `{ score, label, reasons[], confidence }`.
  - Valuation: P/E, P/B.
  - Momentum: 3, 6 and 12 month price trend, price against 200-day average.
  - Quality: dividend yield.
  - Weights and buy/sell thresholds live in one config object.
  - Missing data lowers confidence and is never treated as zero.
- `src/scan.ts`: CLI entry (`bun run scan`). Fetches, writes to the DB, logs per-stock failures without aborting the run.
- `src/server.ts` and `index.html`: `Bun.serve()` with HTML imports. Sortable, filterable table of label, score and top reasons, with a detail row per stock and a "last scanned" timestamp.

## Data flow

`bun run scan` -> `avanza.ts` -> `db.ts` (SQLite). Browser -> `server.ts` -> read DB -> `score.ts` -> JSON -> table. Scoring happens at read time so weights can be re-tuned without refetching.

## Error handling

- A failed fetch for one stock is logged and skipped; the scan continues.
- Fields Avanza does not return are stored as null and reduce confidence in the score.
- The server shows the last scan time so stale data is visible.

## Testing

`bun test`:
- `score.ts` with fixed inputs, including missing-data cases and threshold edges.
- `avanza.ts` parsers against saved sample responses.

## Out of scope

Portfolio tracking, alerts, accounts, trading, other markets, any LLM use.

## Known risk

Not yet verified what Avanza's endpoints return. If fundamentals such as P/E are not exposed, valuation and quality signals shrink to what is available. The first implementation step is a small probe to check this, and the scoring config is adjusted to match.
