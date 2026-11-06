import { expect, test } from "bun:test";
import { fetchStocks, parseInfo, parseStocks } from "./avanza";

const fixture = await Bun.file("fixtures/stock-list.json").json();
const noSleep = async () => {};
const jsonRes = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

test("parses the fixture into figures", () => {
  const stocks = parseStocks(fixture);
  expect(stocks.length).toBe(40);
  expect(stocks[0]).toEqual({
    id: "5247",
    name: "Investor B",
    ticker: "INVE B",
    price: 427.95,
    pe: 6.11,
    pb: 1.19,
    dividendYield: 0.0131,
    change1d: 0.002,
    change3m: 0.0412,
    change6m: 0.1504,
    change1y: 0.3649,
    sma200Distance: 0.1081,
  });
});

test("missing field becomes null", () => {
  const copy = structuredClone(fixture);
  delete copy.stocks[0].priceEarningsRatio;
  expect(parseStocks(copy)[0]!.pe).toBeNull();
});

test("garbage input throws", () => {
  expect(() => parseStocks("<html>")).toThrow();
  expect(() => parseStocks({})).toThrow();
});

test("retries on 429 then succeeds", async () => {
  let calls = 0;
  const f = (async () => (++calls <= 2 ? new Response("slow down", { status: 429 }) : jsonRes(fixture))) as unknown as typeof fetch;
  const stocks = await fetchStocks({ fetchImpl: f, sleep: noSleep });
  expect(stocks.length).toBe(40);
  expect(calls).toBe(3);
});

test("html body instead of json throws", async () => {
  const f = (async () => new Response("<html>blocked</html>", { status: 200 })) as unknown as typeof fetch;
  await expect(fetchStocks({ fetchImpl: f, sleep: noSleep })).rejects.toThrow();
});

test("gives up after repeated 5xx", async () => {
  const f = (async () => new Response("err", { status: 503 })) as unknown as typeof fetch;
  await expect(fetchStocks({ fetchImpl: f, sleep: noSleep })).rejects.toThrow(/503/);
});

test("parseChart keeps timestamp and close, drops bad candles", async () => {
  const { parseChart } = await import("./avanza");
  expect(parseChart({ ohlc: [{ timestamp: 1, close: 2.5 }, { timestamp: 2 }, null] })).toEqual([
    { t: 1, open: null, high: null, low: null, close: 2.5, volume: null },
  ]);
  expect(() => parseChart({})).toThrow();
});

test("fetchChart maps range to period+resolution and rejects unknown ranges", async () => {
  const { fetchChart } = await import("./avanza");
  let url = "";
  const f = (async (u: string) => {
    url = u;
    return jsonRes({ ohlc: [] });
  }) as unknown as typeof fetch;
  await fetchChart("1", "10y", f);
  expect(url).toContain("timePeriod=ten_years&resolution=week");
  await expect(fetchChart("1", "bogus", f)).rejects.toThrow(/range/);
});

test("parseInfo: top 10 owners sorted, this year's reports only, non-https links dropped", () => {
  const owners = Array.from({ length: 12 }, (_, i) => ({ name: `O${i}`, percentOfCapital: i }));
  const ev = (eventDate: string, reportUrl: string) => ({
    reportPeriodAndYear: { reportPeriod: "Q1", financialYear: 2026 },
    earningsCallEvent: { eventDate, reportUrl, pdfUrl: "https://x/a.pdf" },
  });
  const info = parseInfo(
    { sectors: [{ sectorName: "Finans" }] },
    {
      companyOwners: { owners, updated: "2026-06-30" },
      companyReports: [ev("2025-10-01T00:00:00Z", "https://x/old"), ev("2026-04-22T06:30:00Z", "javascript:alert(1)")],
    },
    { articles: [{ headline: " Hej ", timePublishedMillis: 5, newsSource: "Direkt", fullArticleLink: "https://p/1" }, { headline: "x" }] },
    2026,
  );
  expect(info.owners.map((o) => o.name).slice(0, 2)).toEqual(["O11", "O10"]);
  expect(info.owners).toHaveLength(10);
  expect(info.reports).toEqual([{ period: "Q1 2026", date: "2026-04-22", reportUrl: null, callUrl: "https://x/a.pdf" }]);
  expect(info.news).toEqual([{ t: 5, headline: "Hej", source: "Direkt", url: "https://p/1" }]);
  expect(info.sectors).toEqual(["Finans"]);
  expect(parseInfo(null, null, null, 2026).owners).toEqual([]);
});

test("parseInfo: events cover all report years and past+future dividends", () => {
  const details = {
    companyReports: [{ reportPeriodAndYear: { reportPeriod: "Q1", financialYear: 2024 }, earningsCallEvent: { eventDate: "2024-04-18T00:00:00" } }],
    dividends: { events: [{ exDate: "2026-11-06", amount: 1.6, currencyCode: "SEK" }], pastEvents: [{ exDate: "2025-11-07", amount: 4, currencyCode: "SEK" }, { exDate: "bad" }] },
  };
  expect(parseInfo(null, details, null, 2026).events).toEqual([
    { date: "2024-04-18", kind: "report", label: "Rapport Q1 2024" },
    { date: "2026-11-06", kind: "dividend", label: "Utdelning 1.6 SEK" },
    { date: "2025-11-07", kind: "dividend", label: "Utdelning 4 SEK" },
  ]);
});
