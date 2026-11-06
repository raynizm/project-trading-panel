import { expect, test } from "bun:test";
import { buy, login, logout, portfolio, register, userFor } from "./account";
import { openDb, saveStocks } from "./db";
import type { StockFigures } from "./score";

const mk = (id: string, price: number | null): StockFigures => ({
  id,
  name: `Name ${id}`,
  ticker: `T${id}`,
  price,
  pe: 8,
  pb: 1,
  dividendYield: 0.05,
  change1d: 0,
  change3m: 0,
  change6m: 0,
  change1y: 0,
  sma200Distance: 0,
});

test("register, login, session lookup, logout", async () => {
  const db = openDb(":memory:");
  await register(db, "alice", "password1");
  await expect(register(db, "alice", "password1")).rejects.toThrow("upptaget");
  await expect(register(db, "bo", "password1")).rejects.toThrow("Användarnamnet");
  await expect(register(db, "bob", "short")).rejects.toThrow("Lösenordet");
  expect(await login(db, "alice", "wrong-pass")).toBeNull();
  expect(await login(db, "nobody", "password1")).toBeNull();
  const token = (await login(db, "alice", "password1"))!;
  expect(userFor(db, token)?.username).toBe("alice");
  expect(userFor(db, "bogus")).toBeNull();
  logout(db, token);
  expect(userFor(db, token)).toBeNull();
});

test("buy tracks cash and profit as the price moves; users are isolated", async () => {
  const db = openDb(":memory:");
  const a = await register(db, "alice", "password1");
  const b = await register(db, "bobby", "password1");
  saveStocks(db, [mk("1", 100), mk("2", null)], "t0");
  buy(db, a, "1", 10);
  buy(db, a, "1", 10);
  expect(portfolio(db, a).cash).toBe(100_000 - 2000);
  saveStocks(db, [mk("1", 110)], "t1"); // next scan: price up 10%
  const p = portfolio(db, a);
  expect(p.positions).toHaveLength(1);
  expect(p.positions[0]).toMatchObject({ shares: 20, avgCost: 100, price: 110, pnl: 200 });
  expect(p.positions[0]!.pnlPct).toBeCloseTo(0.1);
  expect(p.total).toBe(100_200);
  expect(portfolio(db, b).positions).toEqual([]);
});

test("buy rejects bad input and overspending without changing anything", async () => {
  const db = openDb(":memory:");
  const a = await register(db, "alice", "password1");
  saveStocks(db, [mk("1", 100), mk("2", null)], "t0");
  for (const n of [0, -1, 1.5, NaN]) expect(() => buy(db, a, "1", n)).toThrow("heltal");
  expect(() => buy(db, a, "9", 1)).toThrow("Okänd");
  expect(() => buy(db, a, "2", 1)).toThrow("Ingen kurs");
  expect(() => buy(db, a, "1", 1001)).toThrow("Inte tillräckligt");
  expect(portfolio(db, a)).toMatchObject({ cash: 100_000, positions: [] });
});

test("a position survives its stock leaving the scan, valued at cost", async () => {
  const db = openDb(":memory:");
  const a = await register(db, "alice", "password1");
  saveStocks(db, [mk("1", 100)], "t0");
  buy(db, a, "1", 5);
  saveStocks(db, [mk("2", 50)], "t1");
  expect(portfolio(db, a).positions[0]).toMatchObject({ name: "Name 1", price: 100, pnl: 0 });
});
