# Stock Screener Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A local Bun app that scans Swedish stocks on avanza.se, scores them with transparent rules, and shows buy/hold/sell labels with reasons on a web page.

**Architecture:** `bun run scan` fetches Avanza data into SQLite. A `Bun.serve()` server reads the DB, scores at read time with a pure scoring function, and serves a table page. All Avanza access is isolated in one module.

**Tech Stack:** Bun, TypeScript, `bun:sqlite`, `bun test`, plain TS frontend via HTML import (no framework).

**Spec:** `docs/superpowers/specs/2026-11-02-stock-screener-design.md`

## Global Constraints

- Use Bun only: `bun test`, `bun check`, `bun run`, `bun install`. No Node, no express, no better-sqlite3 (CLAUDE.md).
- Only `src/avanza.ts` may talk to Avanza.
- Scan is manual, rate-limited to at most 1 request per 500 ms.
- Missing data is stored as null and lowers confidence; it is never treated as 0.
- Scoring weights and buy/sell thresholds live in one config object.
- Out of scope: portfolio, alerts, accounts, trading, other markets, LLM use.

## Review Focus

- Stock with fewer than 200 closes (new listing): no 200-day signal, lower confidence, no crash. Pinned in Task 2.
- Zero or negative P/E (loss-making): scored as bad, reason says so, never divides or ranks as "cheap". Pinned in Task 2.
- Avanza returns HTTP 429, 5xx, or an HTML page instead of JSON: that stock is logged and skipped, existing DB rows survive. Pinned in Task 4.
- Scanning twice in one day: rows are replaced, not duplicated. Pinned in Task 3.
- Empty DB (never scanned): page shows an empty state with a hint to run the scan, not an error. Pinned in Task 5.
- Stock name containing `<`, `&` or quotes: rendered as text, not HTML. Pinned in Task 5.

---

### Task 1: Scaffold and Avanza probe

The spec's known risk: Avanza's endpoints are unverified. This task finds out what is available and saves samples that later tasks parse. If fundamentals (P/E, P/B, yield) are not exposed, stop and tell the user before continuing: Task 2's config must shrink to available signals.

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore` (ignore `node_modules`, `data/`), `scripts/probe.ts`, `fixtures/` (saved samples)

**Interfaces:**
- Produces: `fixtures/stock-list.json`, `fixtures/stock-info.json`, `fixtures/chart.json` (raw Avanza responses for one real stock), and a short note in `docs/superpowers/plans/probe-notes.md` listing each endpoint URL, which fields hold name, ticker, P/E, P/B, dividend yield, and daily closes, and how the full Swedish stock list is obtained.

- [ ] **Step 1: Scaffold.** `bun init -y`, add scripts `scan` -> `bun src/scan.ts`, `start` -> `bun --hot src/server.ts`, `test` -> `bun test`. Run `git init` only after the user confirms they want a repo.
- [ ] **Step 2: Write `scripts/probe.ts`.** Open avanza.se in the browser via the Playwright tools, watch network requests on a stock page and the stock list page, then fetch the discovered endpoints with `fetch` and write the raw JSON to `fixtures/`. Keep to a handful of requests.
- [ ] **Step 3: Write probe notes.** Record the endpoints and field mapping. State plainly which of P/E, P/B, dividend yield and price history exist.
- [ ] **Step 4: Verify.** Run `bun scripts/probe.ts`. Expected: three non-empty fixture files and the notes file. Checkpoint: if P/E, P/B and yield are all missing, stop and report.

### Task 2: Scoring

**Files:**
- Create: `src/score.ts`
- Test: `src/score.test.ts`

**Interfaces:**
- Produces:
  - `type StockFigures = { id: string; name: string; ticker: string; pe: number | null; pb: number | null; dividendYield: number | null; closes: number[] }` (`closes` daily, oldest first; `dividendYield` as a fraction, 0.04 = 4%)
  - `type Label = "buy" | "hold" | "sell"`
  - `type ScoreResult = { score: number; label: Label; reasons: string[]; confidence: number }`
  - `export const defaultConfig: { weights: { valuation: number; momentum: number; quality: number }; buyAt: number; sellAt: number }`, initial values `{ valuation: 0.4, momentum: 0.4, quality: 0.2 }`, `buyAt: 0.3`, `sellAt: -0.3`
  - `export function score(f: StockFigures, cfg = defaultConfig): ScoreResult`

Rules (each signal is in [-1, 1], clamped):
- Valuation = mean of available: P/E signal `(20 - pe) / 20`; P/B signal `(2 - pb) / 2`. `pe <= 0` gives -1 with reason "loss-making (P/E <= 0)".
- Momentum = mean of available: returns over 63, 126 and 252 trading days as `r / 0.3`; last close against its 200-day average as `(close / sma200 - 1) / 0.2`. A return or SMA is available only if `closes` is long enough.
- Quality = `(dividendYield - 0.02) / 0.04`.
- `score` = sum(weight x signal) / sum(weights of available signals); `confidence` = sum(weights of available signals) / sum(all weights). No signals available gives score 0, confidence 0, label "hold".
- Label: `score >= buyAt` buy, `score <= sellAt` sell, else hold. Each available signal adds one human-readable string to `reasons`.

- [ ] **Step 1: Write failing tests** in `src/score.test.ts`:
  - `cheap uptrending stock is buy`: pe 8, pb 1, yield 0.05, 260 closes rising 100 -> 160; expect `label === "buy"`, `confidence === 1`, `reasons.length >= 3`.
  - `expensive downtrending stock is sell`: pe 60, pb 8, yield 0, closes falling 160 -> 100; expect `label === "sell"`.
  - `negative pe is penalised`: pe -5 (others null, closes empty); expect valuation reason contains `loss-making` and `label !== "buy"`.
  - `short history skips 200-day signal`: 50 closes only, other fields null; expect no throw, `confidence < 0.5`.
  - `no data gives hold with zero confidence`: all null, empty closes; expect `{ score: 0, label: "hold", confidence: 0 }`.
  - `threshold edges`: a case scoring exactly `buyAt` is "buy" and exactly `sellAt` is "sell" (use a custom cfg with a single weighted signal).
- [ ] **Step 2: Run** `bun test src/score.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement `score`** in `src/score.ts` per the rules above.
- [ ] **Step 4: Run** `bun test src/score.test.ts`. Expected: all PASS.

### Task 3: Database

**Files:**
- Create: `src/db.ts`
- Test: `src/db.test.ts`

**Interfaces:**
- Consumes: `StockFigures` from Task 2.
- Produces:
  - `export function openDb(path: string): Database` (use `":memory:"` in tests; creates tables `stocks(id TEXT PRIMARY KEY, name, ticker, pe REAL, pb REAL, dividend_yield REAL, scanned_at TEXT)` and `prices(stock_id TEXT, date TEXT, close REAL, PRIMARY KEY(stock_id, date))`)
  - `export function saveStock(db: Database, f: StockFigures & { dates: string[] }, scannedAt: string): void` (replaces the stock row and its prices in one transaction; `dates` parallel to `closes`, ISO dates)
  - `export function loadStocks(db: Database): { figures: StockFigures; scannedAt: string }[]`

- [ ] **Step 1: Write failing tests:** `round trip keeps nulls as null` (save with `pe: null`, load, expect `pe === null`); `saving twice does not duplicate` (save same id twice, expect one stock and `closes.length` unchanged); `closes load oldest first`.
- [ ] **Step 2: Run** `bun test src/db.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the three functions with `bun:sqlite`; `saveStock` runs inside `db.transaction`.
- [ ] **Step 4: Run** `bun test src/db.test.ts`. Expected: PASS.

### Task 4: Avanza client

**Files:**
- Create: `src/avanza.ts`
- Test: `src/avanza.test.ts` (parses the Task 1 fixtures)

**Interfaces:**
- Consumes: `StockFigures` (Task 2); fixtures and endpoint notes (Task 1).
- Produces:
  - `export function parseStockList(json: unknown): { id: string; name: string; ticker: string }[]`
  - `export function parseStockInfo(json: unknown): { pe: number | null; pb: number | null; dividendYield: number | null }`
  - `export function parseChart(json: unknown): { dates: string[]; closes: number[] }`
  - `export async function listStocks(): Promise<{ id: string; name: string; ticker: string }[]>`
  - `export async function fetchStock(s: { id: string; name: string; ticker: string }): Promise<StockFigures & { dates: string[] }>` (throws on failure)

- [ ] **Step 1: Write failing parser tests** against the fixtures: expected counts and one known stock's exact name/ticker/P/E taken from the fixture; `missing field becomes null` (delete P/E from a copy of the fixture, expect `pe === null`); `html or garbage input throws a clear error` (pass `"<html>"` and `{}`).
- [ ] **Step 2: Run** `bun test src/avanza.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement the parsers** using the Task 1 field mapping. Yield from Avanza is a percentage; convert to a fraction.
- [ ] **Step 4: Implement `listStocks` and `fetchStock`** with a shared `get(url)` helper: at least 500 ms between requests, up to 2 retries with backoff on network error, 429 or 5xx, and a thrown error if the body is not JSON. Add a test with a stubbed `fetch` that returns 429 twice then the fixture (expect success), and one returning HTML (expect throw).
- [ ] **Step 5: Run** `bun test src/avanza.test.ts`. Expected: PASS.

### Task 5: Scan CLI, server and page

**Files:**
- Create: `src/scan.ts`, `src/server.ts`, `index.html`, `src/page.ts`
- Test: `src/server.test.ts`

**Interfaces:**
- Consumes: `listStocks`, `fetchStock` (Task 4); `openDb`, `saveStock`, `loadStocks` (Task 3); `score`, `ScoreResult` (Task 2).
- Produces:
  - `export async function runScan(db: Database, deps = { listStocks, fetchStock }): Promise<{ ok: number; failed: number }>` in `src/scan.ts`; a failed stock is logged with its ticker and skipped, never aborting the run or deleting its existing rows. `scan.ts` run directly opens `data/aurora.db` and calls `runScan`.
  - `export function scoredRows(db: Database): { rows: Array<{ name: string; ticker: string } & ScoreResult>; lastScanned: string | null }`
  - Route `GET /api/stocks` returns `scoredRows(db)` as JSON; `GET /` serves `index.html`.

- [ ] **Step 1: Write failing tests** in `src/server.test.ts` using an in-memory DB and stub deps:
  - `runScan skips a failing stock and keeps going` (stub throws for one of three; expect `{ ok: 2, failed: 1 }`).
  - `failed fetch leaves previously saved stock intact`.
  - `scoredRows on empty db` returns `{ rows: [], lastScanned: null }`.
  - `scoredRows labels and reasons present` for one saved stock.
- [ ] **Step 2: Run** `bun test src/server.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `runScan`, `scoredRows` and `Bun.serve()` routes (HTML import for `/`, per CLAUDE.md).
- [ ] **Step 4: Run** `bun test src/server.test.ts`. Expected: PASS.
- [ ] **Step 5: Implement `src/page.ts` and `index.html`.** Fetch `/api/stocks`; render a table (ticker, name, label, score, confidence, top reasons) sortable by clicking headers, a label filter (all/buy/hold/sell), and "Last scanned: ..." text. Empty rows shows "No data yet. Run `bun run scan`." Build all cells with `textContent`, never `innerHTML`.
- [ ] **Step 6: Verify in the browser.** Seed the DB with one stock named `<b>A&B "Test"</b>` (via a throwaway script), run `bun run start`, open the page with Playwright, and confirm the name shows as literal text, sorting and filtering work, and an empty DB shows the hint.

### Task 6: End-to-end check

- [ ] **Step 1:** Run `bun check` and `bun test`. Expected: no type errors, all tests PASS.
- [ ] **Step 2:** Run `bun run scan` against real Avanza. Expected: a summary `ok/failed` count with `failed` small. Then `bun run start` and confirm the page shows real labels with plausible reasons. Report any stock count shortfall honestly.
