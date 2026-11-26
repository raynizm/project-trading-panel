import type { Database } from "bun:sqlite";

// News sentiment from a self-hosted laya server (github.com/NandhaKishorM/laya, `laya-serve`).
export type Sentiment = "positive" | "negative" | "neutral";
const SENTIMENTS: Sentiment[] = ["positive", "negative", "neutral"];

export type Article = { key: string; text: string };

// Matches StockInfo.news items so the client can join on it
export const articleKey = (t: number, headline: string) => `${t}|${headline}`;

/** Articles from Avanza's raw news response, filtered the same way parseInfo does. */
export function articlesFrom(news: any, company: string): Article[] {
  return ((news?.articles ?? []) as any[]).flatMap((a) => {
    if (typeof a?.headline !== "string" || typeof a.timePublishedMillis !== "number") return [];
    const headline = a.headline.trim();
    const intro = typeof a.intro === "string" ? `\n${a.intro.trim()}` : "";
    return [{ key: articleKey(a.timePublishedMillis, headline), text: `Bolag: ${company}\nRubrik: ${headline}${intro}` }];
  });
}

const QUESTION = {
  sentiment: {
    type: "choice",
    instructions: "Is this news item good or bad for the named company and its shareholders?",
    criteria: {
      positive: "Good news: higher earnings or sales, raised guidance or target price, buy recommendation, large order, successful deal",
      negative: "Bad news: losses, lowered guidance or target price, sell recommendation, layoffs, lawsuits, failed deal",
      neutral: "Neither clearly good nor bad: routine notices, scheduled events, mixed or purely factual information",
    },
  },
};

export type LayaOptions = { url?: string; apiKey?: string; fetchImpl?: typeof fetch; timeoutMs?: number };

/** One batch request to laya; articles laya gives no valid label for are left out. */
export async function classify(articles: Article[], o: LayaOptions = {}): Promise<Map<string, Sentiment>> {
  const out = new Map<string, Sentiment>();
  if (articles.length === 0) return out;
  const { url = Bun.env.LAYA_URL ?? "http://localhost:8000", apiKey = Bun.env.LAYA_API_KEY, fetchImpl = fetch, timeoutMs = 60_000 } = o;
  const res = await fetchImpl(`${url}/v1/systemone/batch`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(apiKey ? { authorization: `Bearer ${apiKey}` } : {}) },
    body: JSON.stringify({ model: "multilingual", states: articles.slice(0, 64).map((a) => ({ body: a.text })), questions: QUESTION }), // laya caps a batch at 64
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`laya HTTP ${res.status}`);
  const body = (await res.json()) as any;
  ((body?.results ?? []) as any[]).forEach((r, i) => {
    const c = r?.answers?.sentiment?.choice;
    if (SENTIMENTS.includes(c) && articles[i]) out.set(articles[i].key, c);
  });
  return out;
}

export function saveSentiments(db: Database, stockId: string, s: Map<string, Sentiment>, at = new Date().toISOString()): void {
  const insert = db.prepare("INSERT OR REPLACE INTO news_sentiment VALUES (?,?,?,?)");
  db.transaction(() => {
    for (const [key, v] of s) insert.run(stockId, key, v, at);
  })();
}

export function loadSentiments(db: Database, stockId: string): Record<string, Sentiment> {
  const rows = db.query("SELECT key, sentiment FROM news_sentiment WHERE stock_id = ?").all(stockId) as { key: string; sentiment: Sentiment }[];
  return Object.fromEntries(rows.map((r) => [r.key, r.sentiment]));
}
