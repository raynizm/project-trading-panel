import { expect, test } from "bun:test";
import { ema, macd, rsi } from "./indicators";

test("rsi is 100 on a rising series, 0 on a falling one, null when short", () => {
  const up = Array.from({ length: 30 }, (_, i) => i + 1);
  expect(rsi(up)).toBe(100);
  expect(rsi([...up].reverse())).toBe(0);
  expect(rsi([1, 2, 3])).toBeNull();
});

test("ema of a constant is the constant", () => {
  expect(ema([5, 5, 5], 3)).toEqual([5, 5, 5]);
});

test("macd histogram is positive in an uptrend, null when short", () => {
  expect(macd(Array.from({ length: 60 }, (_, i) => 100 + i * i * 0.1))!.hist).toBeGreaterThan(0);
  expect(macd([1, 2, 3])).toBeNull();
});
