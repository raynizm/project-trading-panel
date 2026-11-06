import { expect, test } from "bun:test";
import { sma } from "./sma";

test("sma is null until the window is full, then averages the last n", () => {
  expect(sma([10, 20, 30, 40], 3)).toEqual([null, null, 20, 30]);
  expect(sma([], 3)).toEqual([]);
});
