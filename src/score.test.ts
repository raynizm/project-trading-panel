import { expect, test } from "bun:test";
import { defaultConfig, type StockFigures, score } from "./score";

const base: StockFigures = {
  id: "1",
  name: "Test AB",
  ticker: "TEST",
  price: 100,
  pe: null,
  pb: null,
  dividendYield: null,
  change1d: null,
  change3m: null,
  change6m: null,
  change1y: null,
  sma200Distance: null,
};
const mk = (o: Partial<StockFigures>): StockFigures => ({ ...base, ...o });

test("cheap uptrending stock is buy", () => {
  const r = score(mk({ pe: 8, pb: 1, dividendYield: 0.05, change3m: 0.15, change6m: 0.25, change1y: 0.4, sma200Distance: 0.15 }));
  expect(r.label).toBe("buy");
  expect(r.confidence).toBe(1);
  expect(r.reasons.length).toBeGreaterThanOrEqual(3);
});

test("expensive downtrending stock is sell", () => {
  const r = score(mk({ pe: 60, pb: 8, dividendYield: 0, change3m: -0.3, change6m: -0.4, change1y: -0.5, sma200Distance: -0.2 }));
  expect(r.label).toBe("sell");
});

test("negative pe is penalised with a reason", () => {
  const r = score(mk({ pe: -5 }));
  expect(r.reasons.some((x) => x.includes("förlustbringande"))).toBe(true);
  expect(r.label).not.toBe("buy");
});

test("new listing with only 3m change has low confidence and does not throw", () => {
  const r = score(mk({ change3m: 0.1 }));
  expect(r.confidence).toBeCloseTo(0.4);
});

test("no data gives hold with zero confidence", () => {
  expect(score(base)).toEqual({ score: 0, label: "hold", confidence: 0, reasons: [] });
});

test("scores exactly at thresholds get buy and sell", () => {
  const cfg = { weights: { valuation: 1, momentum: 0, quality: 0 }, buyAt: 0.3, sellAt: -0.3 };
  expect(score(mk({ pe: 14 }), cfg).label).toBe("buy");
  expect(score(mk({ pe: 26 }), cfg).label).toBe("sell");
  expect(score(mk({ pe: 20 }), cfg).label).toBe("hold");
});

test("defaultConfig weights", () => {
  expect(defaultConfig.weights).toEqual({ valuation: 0.4, momentum: 0.4, quality: 0.2 });
});

test("low-confidence score is shrunk toward zero", () => {
  const quality = score(mk({ dividendYield: 0.06 })); // max signal, only 20% of weight available
  expect(quality.score).toBeCloseTo(0.2);
  expect(quality.label).toBe("hold");
  expect(score(mk({ change3m: 0.3 })).score).toBeCloseTo(0.4);
});

test("negative pe is sell, pe 0 is loss-making", () => {
  expect(score(mk({ pe: -5 })).label).toBe("sell");
  expect(score(mk({ pe: 0 })).reasons[0]).toContain("förlustbringande");
});

test("negative pb (negative equity) is penalised, not cheap", () => {
  const r = score(mk({ pb: -7.5 }));
  expect(r.reasons.some((x) => x.includes("negativt eget kapital"))).toBe(true);
  expect(r.score).toBeLessThan(0);
});
