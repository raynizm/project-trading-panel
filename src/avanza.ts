// The only module that talks to Avanza. Endpoint is undocumented and may change or be restricted by their terms.
import type { StockFigures } from "./score";

const URL = "https://www.avanza.se/_api/market-stock-filter/stocks";
const MARKETS = ["se.xsto.large cap stockholm", "se.xsto.mid cap stockholm", "se.xsto.small cap stockholm"];
const PAGE = 1000;
const MAX_ATTEMPTS = 3;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseStocks(json: unknown): StockFigures[] {
  const stocks = (json as { stocks?: unknown })?.stocks;
  if (!Array.isArray(stocks)) throw new Error("Unexpected Avanza response: no stocks array");
  return stocks.map((s: any) => ({
    id: String(s.orderbookId),
    name: String(s.name),
    ticker: String(s.shortName),
    price: num(s.lastPrice),
    pe: num(s.priceEarningsRatio),
    pb: num(s.priceBookRatio),
    dividendYield: num(s.directYield),
    change1d: num(s.oneDayChangePercent),
    change3m: num(s.threeMonthsChangePercent),
    change6m: num(s.sixMonthsChangePercent),
    change1y: num(s.oneYearChangePercent),
    sma200Distance: num(s.sma200),
  }));
}

type Deps = { fetchImpl?: typeof fetch; sleep?: (ms: number) => Promise<void> };

async function fetchPage(offset: number, { fetchImpl = fetch, sleep = (ms) => Bun.sleep(ms) }: Deps): Promise<unknown> {
  const body = JSON.stringify({
    filter: { sectors: [], marketPlaces: MARKETS },
    offset,
    limit: PAGE,
    sortBy: { field: "numberOfOwners", order: "desc" },
  });
  let lastError = "";
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const res = await fetchImpl(URL, { method: "POST", headers: { "content-type": "application/json" }, body });
      if (res.ok) {
        const text = await res.text();
        try {
          return JSON.parse(text);
        } catch {
          throw new Error("Avanza returned non-JSON");
        }
      }
      lastError = `Avanza HTTP ${res.status}`;
      if (res.status !== 429 && res.status < 500) throw new Error(lastError); // 4xx other than 429: retrying won't help
    } catch (e) {
      lastError = (e as Error).message;
      if (lastError.includes("non-JSON") || /HTTP 4(?!29)/.test(lastError)) throw e;
    }
    if (attempt < MAX_ATTEMPTS) await sleep(1000 * attempt);
  }
  throw new Error(`${lastError} after ${MAX_ATTEMPTS} attempts`);
}

export async function fetchStocks(deps: Deps = {}): Promise<StockFigures[]> {
  const all: StockFigures[] = [];
  for (let offset = 0; ; offset += PAGE) {
    const page = parseStocks(await fetchPage(offset, deps));
    all.push(...page);
    if (page.length < PAGE) return all;
  }
}

// Full OHLCV is kept (not just close) because it is stored for backtesting.
export type Candle = { t: number; open: number | null; high: number | null; low: number | null; close: number; volume: number | null };

export function parseChart(json: unknown): Candle[] {
  const ohlc = (json as { ohlc?: unknown })?.ohlc;
  if (!Array.isArray(ohlc)) throw new Error("Unexpected Avanza response: no ohlc array");
  return ohlc.flatMap((c: any) =>
    typeof c?.close === "number" && typeof c?.timestamp === "number"
      ? [{ t: c.timestamp, open: num(c.open), high: num(c.high), low: num(c.low), close: c.close, volume: num(c.totalVolumeTraded) }]
      : [],
  );
}

// Avanza rejects some period/resolution pairs (e.g. ten_years+day), so each range fixes its resolution.
export const RANGES = {
  "1d": ["today", "five_minutes"],
  "1w": ["one_week", "hour"],
  "1m": ["one_month", "day"],
  "3m": ["three_months", "day"],
  "6m": ["six_months", "day"],
  ytd: ["this_year", "day"],
  "1y": ["one_year", "day"],
  "3y": ["three_years", "day"],
  "5y": ["five_years", "day"],
  "10y": ["ten_years", "week"],
  all: ["infinity", "month"],
} as const;
export type Range = keyof typeof RANGES;

export async function fetchChart(id: string, range: string = "1y", fetchImpl: typeof fetch = fetch): Promise<Candle[]> {
  if (!/^\d+$/.test(id)) throw new Error("Bad stock id"); // id goes into the URL path
  if (!Object.hasOwn(RANGES, range)) throw new Error("Bad range");
  const [period, resolution] = RANGES[range as Range];
  const res = await fetchImpl(`https://www.avanza.se/_api/price-chart/stock/${id}?timePeriod=${period}&resolution=${resolution}`);
  if (!res.ok) throw new Error(`Avanza HTTP ${res.status}`);
  return parseChart(await res.json());
}

export type StockInfo = {
  sectors: string[];
  owners: { name: string; pct: number }[]; // top 10 by share of capital
  ownersUpdated: string | null;
  news: { t: number; headline: string; source: string; url: string | null }[];
  reports: { period: string; date: string; reportUrl: string | null; callUrl: string | null }[]; // published in `year`, newest first
  events: { date: string; kind: "report" | "dividend"; label: string }[]; // all years, for chart markers
};

const https = (v: unknown): string | null => (typeof v === "string" && v.startsWith("https://") ? v : null); // links end up in href

// Each input may be null when its endpoint failed; the matching part comes back empty.
export function parseInfo(guide: any, details: any, news: any, year: number): StockInfo {
  const owners = ((details?.companyOwners?.owners ?? []) as any[])
    .flatMap((o) => (typeof o?.name === "string" && num(o.percentOfCapital) != null ? [{ name: o.name, pct: o.percentOfCapital as number }] : []))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, 10);
  return {
    sectors: ((guide?.sectors ?? []) as any[]).flatMap((s) => (typeof s?.sectorName === "string" ? [s.sectorName] : [])),
    owners,
    ownersUpdated: typeof details?.companyOwners?.updated === "string" ? details.companyOwners.updated : null,
    news: ((news?.articles ?? []) as any[])
      .flatMap((a) =>
        typeof a?.headline === "string" && num(a.timePublishedMillis) != null
          ? [{ t: a.timePublishedMillis as number, headline: a.headline.trim(), source: String(a.newsSource ?? ""), url: https(a.fullArticleLink) }]
          : [],
      )
      .slice(0, 10),
    events: [
      ...((details?.companyReports ?? []) as any[]).flatMap((r) => {
        const date = r?.earningsCallEvent?.eventDate;
        const p = r?.reportPeriodAndYear;
        return typeof date === "string" ? [{ date: date.slice(0, 10), kind: "report" as const, label: `Rapport ${p?.reportPeriod ?? ""} ${p?.financialYear ?? ""}`.trim() }] : [];
      }),
      ...[...(details?.dividends?.events ?? []), ...(details?.dividends?.pastEvents ?? [])].flatMap((d: any) =>
        typeof d?.exDate === "string" && num(d.amount) != null
          ? [{ date: d.exDate.slice(0, 10), kind: "dividend" as const, label: `Utdelning ${d.amount} ${d.currencyCode ?? ""}`.trim() }]
          : [],
      ),
    ],
    reports: ((details?.companyReports ?? []) as any[])
      .flatMap((r) => {
        const e = r?.earningsCallEvent;
        const date = typeof e?.eventDate === "string" ? e.eventDate.slice(0, 10) : "";
        const p = r?.reportPeriodAndYear;
        return date.startsWith(`${year}-`)
          ? [{ period: `${p?.reportPeriod ?? ""} ${p?.financialYear ?? ""}`.trim(), date, reportUrl: https(e.reportUrl), callUrl: https(e.pdfUrl) }]
          : [];
      })
      .sort((a, b) => b.date.localeCompare(a.date)),
  };
}

// Raw bodies are returned too so the caller can persist them for backtesting.
export async function fetchInfo(id: string, fetchImpl: typeof fetch = fetch, year = new Date().getFullYear()) {
  if (!/^\d+$/.test(id)) throw new Error("Bad stock id");
  const get = (path: string) =>
    fetchImpl(`https://www.avanza.se/_api/market-guide/${path}`)
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);
  const [guide, details, news] = await Promise.all([get(`stock/${id}`), get(`stock/${id}/details`), get(`news/${id}`)]);
  if (!guide && !details && !news) throw new Error("Avanza info unavailable");
  return { raw: { guide, details, news }, info: parseInfo(guide, details, news, year) };
}
