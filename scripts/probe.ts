// Probe: POST the screener endpoint outside the browser, check paging + marketplaces.
const url = "https://www.avanza.se/_api/market-stock-filter/stocks";
const post = async (body: unknown) => {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, json: r.ok ? await r.json() : await r.text() };
};
const a = await post({ filter: { sectors: [], marketPlaces: [] }, offset: 0, limit: 1000, sortBy: { field: "numberOfOwners", order: "desc" } });
console.log("status", a.status);
const j = a.json as any;
console.log("keys", Object.keys(j), "returned", j.stocks?.length, "total?", j.totalNumberOfStocks ?? j.total ?? j.numberOfStocks);
const byMarket: Record<string, number> = {};
for (const s of j.stocks ?? []) byMarket[`${s.marketPlaceCode}/${s.countryCode}`] = (byMarket[`${s.marketPlaceCode}/${s.countryCode}`] ?? 0) + 1;
console.log(byMarket);
const nulls: Record<string, number> = {};
for (const s of j.stocks ?? [])
  for (const k of [
    "priceEarningsRatio",
    "priceBookRatio",
    "directYield",
    "threeMonthsChangePercent",
    "sixMonthsChangePercent",
    "oneYearChangePercent",
    "sma200",
  ])
    if (s[k] == null) nulls[k] = (nulls[k] ?? 0) + 1;
console.log("null counts", nulls);
await Bun.write("fixtures/stock-list.json", JSON.stringify({ ...j, stocks: j.stocks.slice(0, 40) }, null, 1));
