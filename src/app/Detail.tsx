import { cn } from "cn";
import { ChevronLeftIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardContent } from "@/components/ui/card";
import type { Candle, StockInfo } from "../avanza";
import { macd, rsi } from "../indicators";
import { articleKey, type Sentiment } from "../sentiment";
import type { Row } from "../server";
import { api, getChart, getInfo, useLoad } from "./api";
import { nf, pct, TEXT, type Tone, tone } from "./format";
import { PriceChart } from "./PriceChart";
import { Panel, Pill } from "./parts";

export function Detail({ row }: { row: Row }) {
  const info = useLoad(row.id, () => getInfo(row.id)); // optional: failure only hides sectors, markers and the info panels
  const daily = useLoad(row.id, () => getChart(row.id, "5y")); // feeds the moving averages and the signal cards
  return (
    <div className="flex flex-col gap-3">
      <a href="#/" className="inline-flex items-center gap-1 self-start text-sm text-primary hover:underline">
        <ChevronLeftIcon className="size-4" />
        Alla aktier
      </a>
      <PriceChart row={row} info={info.data} daily={daily} />
      {daily.data && <SignalCards d={daily.data} />}
      <KeyFigures row={row} />
      {info.data && <InfoPanels id={row.id} i={info.data} />}
    </div>
  );
}

function KeyFigures({ row: r }: { row: Row }) {
  const dash = (n: number | null, f: (n: number) => string) => (n == null ? "–" : f(n));
  const chg = (n: number | null): [string, Tone | null] => [dash(n, pct), n == null ? null : tone(n)];
  const figs: [string, [string, Tone | null]][] = [
    ["Kurs (SEK)", [dash(r.price, nf), null]],
    ["1 dag", chg(r.change1d)],
    ["3 mån", chg(r.change3m)],
    ["6 mån", chg(r.change6m)],
    ["1 år", chg(r.change1y)],
    ["P/E", [dash(r.pe, String), null]],
    ["P/B", [dash(r.pb, String), null]],
    ["Direktavkastning", [dash(r.dividendYield, (n) => `${nf(n * 100)}%`), null]],
    ["Mot 200-dagarssnitt", chg(r.sma200Distance)],
  ];
  return (
    <Card>
      <CardContent>
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-x-10">
          {figs.map(([k, [v, t]]) => (
            <div key={k} className="flex items-baseline justify-between gap-3 border-b py-2">
              <dt className="text-sm text-muted-foreground">{k}</dt>
              <dd className={cn("text-right text-sm font-semibold", t && TEXT[t])}>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-3 text-xs text-muted-foreground">Varför: {r.reasons.join(" · ") || "ingen data"}</p>
      </CardContent>
    </Card>
  );
}

// RSI / MACD / volume, computed from the 5y daily series
function SignalCards({ d }: { d: Candle[] }) {
  const closes = d.map((p) => p.close);
  const r = rsi(closes);
  const m = macd(closes);
  const vols = d.map((p) => p.volume).filter((v): v is number => v != null);
  const avg = vols.length > 20 ? vols.slice(-21, -1).reduce((a, b) => a + b, 0) / 20 : null;
  const lastV = d.at(-1)?.volume ?? null;
  const ratio = avg && lastV != null ? lastV / avg : null;
  const up = d.length > 1 && closes.at(-1)! >= closes.at(-2)!;
  const na = (title: string) => <Sig title={title} tone="flat" status="Ingen data" value="–" sub="För kort kurshistorik" />;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
      {r == null ? (
        na("RSI (14)")
      ) : (
        <Sig
          title="RSI (14)"
          tone={r < 30 ? "buy" : r > 70 ? "sell" : "flat"}
          status={r < 30 ? "Översåld" : r > 70 ? "Överköpt" : "Neutral"}
          value={nf(r)}
          sub="Under 30 översåld, över 70 överköpt"
        />
      )}
      {m == null ? (
        na("MACD (12, 26, 9)")
      ) : (
        <Sig
          title="MACD (12, 26, 9)"
          tone={m.hist >= 0 ? "buy" : "sell"}
          status={m.prevHist < 0 && m.hist >= 0 ? "Köpkorsning" : m.prevHist >= 0 && m.hist < 0 ? "Säljkorsning" : m.hist >= 0 ? "Positiv" : "Negativ"}
          value={nf(m.line)}
          sub={`Signal ${nf(m.signal)} · histogram ${nf(m.hist)}`}
        />
      )}
      {ratio == null ? (
        na("Volym")
      ) : (
        <Sig
          title="Volym"
          tone={ratio >= 1.5 ? (up ? "buy" : "sell") : "flat"}
          status={ratio >= 1.5 ? "Hög" : ratio < 0.5 ? "Låg" : "Normal"}
          value={`${nf(ratio)}×`}
          sub={`${Math.round(lastV!).toLocaleString("sv-SE")} st mot snitt ${Math.round(avg!).toLocaleString("sv-SE")} (20 dagar)`}
        />
      )}
    </div>
  );
}

function Sig({ title, tone: t, status, value, sub }: { title: string; tone: Tone; status: string; value: string; sub: string }) {
  return (
    <Card size="sm">
      <CardContent className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-0.5">
        <span className="text-xs text-muted-foreground">{title}</span>
        <Pill tone={t} className="col-start-2 row-span-2 row-start-1">
          {status}
        </Pill>
        <b className={cn("font-heading text-2xl font-semibold tracking-tight", TEXT[t])}>{value}</b>
        <small className="col-span-full text-xs text-muted-foreground">{sub}</small>
      </CardContent>
    </Card>
  );
}

// Sectors, top 10 owners, YTD reports and news. Links are https-only (checked server-side); React escapes the text.
function InfoPanels({ id, i }: { id: string; i: StockInfo }) {
  // Mounted after /api/info, so the server has the raw news to label
  const mood = useLoad(id, () => api<{ sentiments: Record<string, Sentiment>; error?: string }>(`/api/sentiment/${encodeURIComponent(id)}`));
  const link = (u: string | null, t: ReactNode) =>
    u ? (
      <a href={u} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
        {t}
      </a>
    ) : null;
  const empty = (t: string) => <p className="text-muted-foreground">{t}</p>;
  const top = i.owners[0]?.pct || 1;
  const row = "flex justify-between gap-3 border-b py-1.5 text-sm";
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] items-start gap-3">
      <Panel title="Största ägare">
        {i.owners.length ? (
          <ol>
            {i.owners.map((o) => (
              <li key={o.name} className={cn(row, "relative")}>
                <span className="truncate">{o.name}</span>
                <b className="font-semibold">{nf(o.pct)}%</b>
                <i className="absolute -bottom-px left-0 h-0.5 bg-primary" style={{ width: `${(o.pct / top) * 100}%` }} />
              </li>
            ))}
          </ol>
        ) : (
          empty("Ingen ägardata")
        )}
        {i.ownersUpdated && <small className="mt-1.5 text-xs text-muted-foreground">Uppdaterad {i.ownersUpdated}</small>}
      </Panel>
      <Panel title="Rapporter i år">
        {i.reports.length ? (
          <ul>
            {i.reports.map((r) => (
              <li key={`${r.period}${r.date}`} className={row}>
                <span>
                  {r.period} <small className="text-xs text-muted-foreground">{r.date}</small>
                </span>
                <span className="flex gap-3">
                  {link(r.reportUrl, "Rapport")}
                  {link(r.callUrl, "Telefonmöte")}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          empty("Inga rapporter hittills i år")
        )}
      </Panel>
      <Panel
        title="Senaste nyheter"
        note={mood.loading ? "Bedömer tonläge…" : mood.data?.error ? "Tonläge saknas (laya svarar inte)" : i.news.length ? "Tonläge bedömt av laya" : undefined}
      >
        {i.news.length ? (
          <ul>
            {i.news.map((n) => (
              <li key={`${n.t}${n.headline}`} className={cn(row, "flex-col gap-0.5")}>
                {link(n.url, n.headline) ?? n.headline}
                <small className="flex items-center gap-2 text-xs text-muted-foreground">
                  <MoodPill s={mood.data?.sentiments[articleKey(n.t, n.headline)]} />
                  {new Date(n.t).toLocaleDateString("sv-SE")} · {n.source}
                </small>
              </li>
            ))}
          </ul>
        ) : (
          empty("Inga nyheter")
        )}
      </Panel>
    </div>
  );
}

const MOOD: Record<Sentiment, [Tone, string]> = { positive: ["buy", "Positiv"], negative: ["sell", "Negativ"], neutral: ["flat", "Neutral"] };

function MoodPill({ s }: { s?: Sentiment }) {
  if (!s) return null;
  const [t, label] = MOOD[s];
  return <Pill tone={t}>{label}</Pill>;
}
