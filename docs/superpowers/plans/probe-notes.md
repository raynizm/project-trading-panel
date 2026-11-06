# Task 1 probe notes (2026-11-02)

## Endpoint

`POST https://www.avanza.se/_api/market-stock-filter/stocks`, no auth or cookies needed.

Body: `{"filter":{"sectors":[],"marketPlaces":["se.xsto.large cap stockholm","se.xsto.mid cap stockholm","se.xsto.small cap stockholm"]},"offset":0,"limit":1000,"sortBy":{"field":"numberOfOwners","order":"desc"}}`

Response: `{ stocks: [...], pagination, totalNumberOfOrderbooks, filterOptions, ... }`. This filter returns all 409 Swedish Large/Mid/Small Cap stocks in one request (limit up to 1000 works; `offset` pages).

## Fields used per stock

`orderbookId` (id), `name`, `shortName` (ticker), `priceEarningsRatio`, `priceBookRatio`, `directYield` (fraction), `threeMonthsChangePercent`, `sixMonthsChangePercent`, `oneYearChangePercent` (fractions), `sma200` (price distance to its 200-day average, as a fraction, e.g. 0.1081 = 10.8% above), `lastPrice`.

Any may be null (observed on 1000 stocks: yield 121 null, P/E 16, P/B 19, 3m 4, 6m 16, 1y 23, sma200 19).

## Rulings (these deviate from the plan)

- Ruling: no chart endpoint, no `prices` table, no `closes`. The screener response already carries 3/6/12-month changes and `sma200`, which are exactly the spec's momentum inputs. Costs: no raw price history, so momentum windows are fixed to what Avanza provides. If wrong: add a chart fetch later in `avanza.ts`.
- Ruling: `StockFigures` becomes `{ id, name, ticker, pe, pb, dividendYield, change3m, change6m, change1y, sma200Distance }` (all but id/name/ticker `number | null`). Task 2 momentum = mean of `change/0.3` for 3m/6m/12m and `sma200Distance/0.2`, over those not null.
- Ruling: the scan is one HTTP request (paged if ever >1000), so the 500 ms rate limit and per-stock failure isolation reduce to: retry on 429/5xx, and write to the DB only after a full successful fetch, inside one transaction, so a failed scan leaves old data intact.
- Ruling: git is not initialised and the user did not ask for it, so commit steps are skipped; progress is tracked here and via todos.
