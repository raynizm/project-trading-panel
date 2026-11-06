import type { Database } from "bun:sqlite";

export const START_CASH = 100_000;
export type User = { id: number; username: string; cash: number };

export async function register(db: Database, username: string, password: string): Promise<number> {
  if (!/^[\w.-]{3,32}$/.test(username)) throw new Error("Användarnamnet måste vara 3–32 bokstäver, siffror, . _ -");
  if (password.length < 8) throw new Error("Lösenordet måste vara minst 8 tecken");
  const hash = await Bun.password.hash(password);
  try {
    return Number(db.query("INSERT INTO users (username,password_hash,cash) VALUES (?,?,?)").run(username, hash, START_CASH).lastInsertRowid);
  } catch {
    throw new Error("Användarnamnet är upptaget");
  }
}

// Returns a session token, or null for a wrong username/password (same answer for both).
export async function login(db: Database, username: string, password: string): Promise<string | null> {
  const u = db.query("SELECT id, password_hash FROM users WHERE username = ?").get(username) as any;
  if (!u || !(await Bun.password.verify(password, u.password_hash))) return null;
  const token = crypto.randomUUID();
  db.query("INSERT INTO sessions (token,user_id) VALUES (?,?)").run(token, u.id);
  return token;
}

export const logout = (db: Database, token: string) => void db.query("DELETE FROM sessions WHERE token = ?").run(token);

export const userFor = (db: Database, token: string | null | undefined): User | null =>
  token
    ? ((db.query("SELECT u.id, u.username, u.cash FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?").get(token) as User | null) ?? null)
    : null;

export function buy(db: Database, userId: number, stockId: string, shares: number, now = new Date().toISOString()): void {
  if (!Number.isInteger(shares) || shares < 1) throw new Error("Antalet aktier måste vara ett heltal på minst 1");
  const s = db.query("SELECT name, ticker, price FROM stocks WHERE id = ?").get(stockId) as any;
  if (!s) throw new Error("Okänd aktie");
  if (s.price == null) throw new Error("Ingen kurs tillgänglig för den här aktien");
  const cost = shares * s.price;
  db.transaction(() => {
    // The cash check is in the UPDATE itself, so two concurrent buys can't overspend.
    const r = db.query("UPDATE users SET cash = cash - ? WHERE id = ? AND cash >= ?").run(cost, userId, cost);
    if (r.changes === 0) throw new Error("Inte tillräckligt med kontanter");
    db.query("INSERT INTO lots (user_id,stock_id,name,ticker,shares,price,bought_at) VALUES (?,?,?,?,?,?,?)").run(
      userId,
      stockId,
      s.name,
      s.ticker,
      shares,
      s.price,
      now,
    );
  })();
}

export type Position = { id: string; name: string; ticker: string; shares: number; avgCost: number; price: number; value: number; pnl: number; pnlPct: number };

// Current price comes from the latest scan; a stock that dropped out of it is valued at cost.
export function portfolio(db: Database, userId: number) {
  const cash = (db.query("SELECT cash FROM users WHERE id = ?").get(userId) as any).cash as number;
  const rows = db
    .query(
      `SELECT l.stock_id id, l.name, l.ticker, SUM(l.shares) shares, SUM(l.shares * l.price) / SUM(l.shares) avgCost, s.price cur
     FROM lots l LEFT JOIN stocks s ON s.id = l.stock_id WHERE l.user_id = ? GROUP BY l.stock_id ORDER BY l.name`,
    )
    .all(userId) as any[];
  const positions: Position[] = rows.map((r) => {
    const price = r.cur ?? r.avgCost,
      value = r.shares * price,
      cost = r.shares * r.avgCost;
    return { id: r.id, name: r.name, ticker: r.ticker, shares: r.shares, avgCost: r.avgCost, price, value, pnl: value - cost, pnlPct: value / cost - 1 };
  });
  return { cash, positions, total: cash + positions.reduce((a, p) => a + p.value, 0), startCash: START_CASH };
}
