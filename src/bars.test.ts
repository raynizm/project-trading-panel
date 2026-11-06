import { test, expect } from "bun:test";
import { heikinAshi, renko, type Pt } from "./bars";

const pt = (t: number, close: number): Pt => ({ t, open: null, high: null, low: null, close });

test("heikin-ashi first bar", () => {
  const [b] = heikinAshi([{ t: 0, open: 10, high: 14, low: 8, close: 12 }]);
  expect(b).toEqual({ t: 0, open: 11, close: 11, high: 14, low: 8 });
});

test("renko: flat price gives no bricks", () => {
  expect(renko([pt(0, 5), pt(1, 5)])).toEqual([]);
});

test("renko: rise then fall makes up then down bricks", () => {
  const bars = renko([pt(0, 0), pt(1, 30), pt(2, 0)]); // brick = 1
  expect(bars.length).toBeGreaterThan(30);
  expect(bars[0]!.close).toBeGreaterThan(bars[0]!.open);
  expect(bars.at(-1)!.close).toBeLessThan(bars.at(-1)!.open);
  for (let i = 1; i < bars.length; i++) expect(Math.abs(bars[i]!.high - bars[i]!.low)).toBeCloseTo(1);
});
