import { expect, test } from "bun:test";
import { openDb } from "./db";
import { articleKey, articlesFrom, classify, loadSentiments, saveSentiments } from "./sentiment";

const raw = {
  articles: [
    { headline: " Vinsten ökar ", intro: "Rekordkvartal.", timePublishedMillis: 1 },
    { headline: "Varsel", timePublishedMillis: 2 },
    { headline: "no time" }, // skipped, same rule as parseInfo
  ],
};

test("articlesFrom keys articles like parseInfo's news and builds the text", () => {
  const a = articlesFrom(raw, "Acme");
  expect(a.map((x) => x.key)).toEqual([articleKey(1, "Vinsten ökar"), articleKey(2, "Varsel")]);
  expect(a[0]!.text).toBe("Bolag: Acme\nRubrik: Vinsten ökar\nRekordkvartal.");
  expect(articlesFrom(null, "Acme")).toEqual([]);
});

test("classify sends one batch to laya and reads each choice", async () => {
  let sent: any;
  const fake = (async (url: string, init: RequestInit) => {
    sent = { url, body: JSON.parse(init.body as string), auth: (init.headers as any).authorization };
    return Response.json({
      results: [{ answers: { sentiment: { choice: "positive", score: 0.9 } } }, { answers: { sentiment: { choice: "weird" } } }],
    });
  }) as unknown as typeof fetch;
  const out = await classify(articlesFrom(raw, "Acme"), { url: "http://laya:1", apiKey: "k", fetchImpl: fake });
  expect(sent.url).toBe("http://laya:1/v1/systemone/batch");
  expect(sent.auth).toBe("Bearer k");
  expect(sent.body.model).toBe("multilingual");
  expect(sent.body.states).toHaveLength(2);
  expect(Object.keys(sent.body.questions.sentiment.criteria)).toEqual(["positive", "negative", "neutral"]);
  expect([...out]).toEqual([[articleKey(1, "Vinsten ökar"), "positive"]]); // unknown labels are dropped
});

test("classify skips the call when there is nothing to classify and fails loudly on HTTP errors", async () => {
  const boom = (async () => new Response("nope", { status: 503 })) as unknown as typeof fetch;
  expect((await classify([], { fetchImpl: boom })).size).toBe(0);
  await expect(classify(articlesFrom(raw, "Acme"), { fetchImpl: boom })).rejects.toThrow("503");
});

test("sentiments are cached per stock", () => {
  const db = openDb(":memory:");
  saveSentiments(db, "1", new Map([["a", "negative"]]));
  expect(loadSentiments(db, "1")).toEqual({ a: "negative" });
  expect(loadSentiments(db, "2")).toEqual({});
});
