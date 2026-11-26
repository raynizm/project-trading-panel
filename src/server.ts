import type { Database } from "bun:sqlite";
import index from "../index.html";
import { buy, login, logout, portfolio, register, userFor } from "./account";
import { fetchChart, fetchInfo, RANGES, type Range } from "./avanza";
import { latestRaw, loadStocks, openDb, saveCandles, saveRaw } from "./db";
import { runScan } from "./scan";
import { type ScoreResult, type StockFigures, score } from "./score";
import { articlesFrom, classify, loadSentiments, saveSentiments } from "./sentiment";

export type Row = StockFigures & ScoreResult;

export function scoredRows(db: Database): { rows: Row[]; lastScanned: string | null } {
  const stored = loadStocks(db);
  const rows = stored.map(({ figures: f }) => ({ ...f, ...score(f) }));
  return { rows, lastScanned: stored[0]?.scannedAt ?? null };
}

if (import.meta.main) {
  await Bun.$`mkdir -p data`;
  const db = openDb("data/aurora.db");
  let scanning = false;
  const sid = (req: Bun.BunRequest) => req.cookies.get("sid");
  const fail = (e: unknown, status = 400) => Response.json({ error: (e as Error).message }, { status });
  const startSession = async (req: Bun.BunRequest, username: string, password: string) => {
    const token = await login(db, username, password);
    if (!token) return fail(new Error("Wrong username or password"), 401);
    // shortcut: sessions never expire server-side; add expiry if this is ever exposed beyond localhost
    req.cookies.set("sid", token, { httpOnly: true, sameSite: "strict", path: "/", maxAge: 60 * 60 * 24 * 30 });
    return Response.json({ username });
  };
  const authed = (h: (req: Bun.BunRequest, userId: number) => Response | Promise<Response>) => (req: Bun.BunRequest) => {
    const u = userFor(db, sid(req));
    return u ? h(req, u.id) : fail(new Error("Not logged in"), 401);
  };
  const creds = async (req: Request) => {
    const b = (await req.json().catch(() => null)) as any;
    return [String(b?.username ?? ""), String(b?.password ?? "")] as const;
  };
  const server = Bun.serve({
    routes: {
      "/": index,
      "/api/stocks": () => Response.json(scoredRows(db)),
      "/api/chart/:id": async (req) => {
        try {
          const range = new URL(req.url).searchParams.get("range") ?? "1y";
          const candles = await fetchChart(req.params.id, range); // validates range
          saveCandles(db, req.params.id, RANGES[range as Range][1], candles);
          return Response.json(candles);
        } catch (e) {
          return fail(e, 502);
        }
      },
      "/api/info/:id": async (req) => {
        try {
          const { raw, info } = await fetchInfo(req.params.id);
          saveRaw(db, req.params.id, raw);
          return Response.json(info);
        } catch (e) {
          return fail(e, 502);
        }
      },
      // Labels for the news /api/info last fetched; only uncached articles go to laya. Laya being down is not an error for the page.
      "/api/sentiment/:id": async (req) => {
        const id = req.params.id;
        const company = loadStocks(db).find((s) => s.figures.id === id)?.figures.name ?? "";
        const cached = loadSentiments(db, id);
        const todo = articlesFrom(latestRaw(db, id, "news"), company).filter((a) => !(a.key in cached));
        try {
          const fresh = await classify(todo);
          saveSentiments(db, id, fresh);
          return Response.json({ sentiments: { ...cached, ...Object.fromEntries(fresh) } });
        } catch (e) {
          return Response.json({ sentiments: cached, error: `Sentiment saknas: ${(e as Error).message}` });
        }
      },
      "/api/me": (req) => {
        const u = userFor(db, sid(req));
        return u ? Response.json({ username: u.username }) : fail(new Error("Not logged in"), 401);
      },
      "/api/register": {
        POST: async (req) => {
          const [u, p] = await creds(req);
          try {
            await register(db, u, p);
          } catch (e) {
            return fail(e);
          }
          return startSession(req, u, p);
        },
      },
      "/api/login": { POST: async (req) => startSession(req, ...(await creds(req))) },
      "/api/logout": {
        POST: (req) => {
          const t = sid(req);
          if (t) logout(db, t);
          req.cookies.delete("sid");
          return Response.json({});
        },
      },
      "/api/portfolio": authed((_req, uid) => Response.json(portfolio(db, uid))),
      "/api/buy": {
        POST: authed(async (req, uid) => {
          const b = (await req.json().catch(() => null)) as any;
          try {
            buy(db, uid, String(b?.id), Number(b?.shares));
          } catch (e) {
            return fail(e);
          }
          return Response.json(portfolio(db, uid));
        }),
      },
      "/api/scan": {
        POST: async () => {
          if (scanning) return Response.json({ error: "En analys pågår redan" }, { status: 409 });
          scanning = true;
          try {
            await runScan(db);
            return Response.json(scoredRows(db));
          } catch (e) {
            return Response.json({ error: (e as Error).message }, { status: 502 });
          } finally {
            scanning = false;
          }
        },
      },
    },
    development: { hmr: true, console: true },
  });
  console.log(`http://localhost:${server.port}`);
}
