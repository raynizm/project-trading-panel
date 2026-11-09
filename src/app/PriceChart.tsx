import { cn } from "cn";
import { type PointerEvent, type SVGProps, useId, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Candle, StockInfo } from "../avanza";
import { heikinAshi, type Pt, renko } from "../bars";
import type { Row } from "../server";
import { sma } from "../sma";
import { getChart, type Loaded, useLoad } from "./api";
import { nf, pct, SV, TINT, tone } from "./format";
import { Pill } from "./parts";

const KINDS = [
  ["line", "Linje"],
  ["candle", "Candlesticks"],
  ["ohlc", "OHLC"],
  ["ha", "Heikin Ashi"],
  ["renko", "Renko"],
] as const;
type Kind = (typeof KINDS)[number][0];

const RANGES = [
  ["1d", "1D"],
  ["1w", "1V"],
  ["1m", "1M"],
  ["3m", "3M"],
  ["6m", "6M"],
  ["ytd", "YTD"],
  ["1y", "1Å"],
  ["3y", "3Å"],
  ["5y", "5Å"],
  ["10y", "10Å"],
  ["all", "Max"],
] as const;

const MAS = [20, 50, 200] as const;
const NY = 10,
  NX = 10; // grid intervals; shortcut: fixed counts, tune per viewport if labels collide
const PLOT_H = "h-[clamp(220px,34vh,380px)]";

// Picks survive navigating between stocks
const prefs: { kind: Kind; range: string } = { kind: "line", range: "ytd" };

type Event = StockInfo["events"][number];

const L = (p: SVGProps<SVGLineElement>) => <line strokeWidth={1} vectorEffect="non-scaling-stroke" {...p} />;

export function PriceChart({ row, info, daily }: { row: Row; info?: StockInfo; daily: Loaded<Candle[]> }) {
  const [kind, setKind] = useState<Kind>(prefs.kind);
  const [range, setRange] = useState(prefs.range);
  const raw = useLoad(`${row.id}|${range}`, () => getChart(row.id, range));
  const [hover, setHover] = useState<{ p: Pt; extra: string } | null>(null);

  const series = raw.data;
  const first = series?.[0];
  const last = series?.at(-1);
  const day = (t: number) =>
    new Date(t).toLocaleString("sv-SE", range === "1d" || range === "1w" ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "short" });

  // Big readout: follows the pointer, else the last point of the loaded range, else the scanned figures
  const shown = hover?.p ?? last;
  const change = shown && first ? shown.close / first.close - 1 : row.change1d;
  const readout = {
    price: shown?.close ?? row.price,
    when: shown ? `${day(shown.t)}${hover?.extra ?? ""}` : "Senaste kurs",
    chip: change == null ? "" : `${pct(change)}${shown ? "" : " idag"}`,
    tone: tone(change ?? 0),
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
          {row.name} · {row.ticker}
          {info?.sectors.map((s) => (
            <Badge key={s} variant="outline">
              {s}
            </Badge>
          ))}
        </CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-2 text-sm">
          <Pill tone={row.label}>{SV[row.label]}</Pill>
          poäng {nf(row.score)} · säkerhet {Math.round(row.confidence * 100)}%
        </CardDescription>
        <CardAction>
          <ToggleGroup
            variant="outline"
            size="sm"
            spacing={0}
            aria-label="Diagramtyp"
            className="flex-wrap"
            value={[kind]}
            onValueChange={(v) => {
              const k = v[0] as Kind | undefined;
              if (k) {
                prefs.kind = k;
                setKind(k);
              }
            }}
          >
            {KINDS.map(([k, l]) => (
              <ToggleGroupItem key={k} value={k}>
                {l}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent>
        <div className="mb-1 flex flex-wrap items-baseline gap-x-3.5 gap-y-1.5">
          <span className="font-heading text-4xl font-semibold tracking-tight">
            {readout.price == null ? "–" : nf(readout.price)}
            <span className="ml-1 text-sm font-medium tracking-normal text-muted-foreground">SEK</span>
          </span>
          {readout.chip && <Badge className={TINT[readout.tone]}>{readout.chip}</Badge>}
          <span className="text-muted-foreground">{readout.when}</span>
        </div>
        <div className="mt-2 text-xs text-muted-foreground">
          {raw.loading ? (
            "Laddar kurs…"
          ) : raw.error ? (
            `Kursdata saknas: ${raw.error.message}`
          ) : (
            <Plot raw={raw.data!} kind={kind} range={range} daily={daily.data ?? []} events={info?.events ?? []} day={day} onHover={setHover} />
          )}
        </div>
        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Tidsperiod"
          className="mt-2.5 grid w-full grid-cols-11"
          value={[range]}
          onValueChange={(v) => {
            if (v[0]) {
              setHover(null);
              prefs.range = v[0] as string;
              setRange(prefs.range);
            }
          }}
        >
          {RANGES.map(([k, l]) => (
            <ToggleGroupItem key={k} value={k} className="min-w-0 px-0">
              {l}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </CardContent>
    </Card>
  );
}

function Plot({
  raw,
  kind,
  range,
  daily,
  events,
  day,
  onHover,
}: {
  raw: Candle[];
  kind: Kind;
  range: string;
  daily: Candle[];
  events: Event[];
  day: (t: number) => string;
  onHover: (h: { p: Pt; extra: string } | null) => void;
}) {
  const gid = `ag${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const [cross, setCross] = useState<number | null>(null);
  if (raw.length < 2) return <>Ingen kursdata</>;
  const candle = kind !== "line"; // bar-based chart
  const pts: Pt[] = kind === "ha" ? heikinAshi(raw) : kind === "renko" ? renko(raw) : raw;
  if (pts.length < 2) return <>För lite kursrörelse för diagrammet</>;

  const lo = Math.min(...pts.map((p) => (candle ? (p.low ?? p.close) : p.close))),
    hi = Math.max(...pts.map((p) => (candle ? (p.high ?? p.close) : p.close))),
    span = hi - lo || 1;
  const y = (v: number) => 100 - ((v - lo) / span) * 100;
  const w = 1000 / pts.length;
  const xs = (i: number) => (candle ? (i + 0.5) * w : (i / (pts.length - 1)) * 1000);
  const lastPt = raw.at(-1)!;
  const up = lastPt.close >= raw[0]!.close;
  const cur = Math.min(100, Math.max(0, y(lastPt.close))); // clamp: Renko/Heikin Ashi ranges can miss the real price
  const lineD = pts.map((p, i) => `${i ? "L" : "M"}${xs(i).toFixed(1)} ${y(p.close).toFixed(1)}`).join("");

  // Moving averages are over daily closes (5y series), so long ones have history even on short ranges
  const dc = daily.map((p) => p.close);
  const maPaths = MAS.map((n) => {
    const m = sma(dc, n);
    let j = -1,
      d = ""; // j: latest daily candle at or before the point's time; flat across intraday points
    pts.forEach((p, i) => {
      while (j + 1 < daily.length && daily[j + 1]!.t <= p.t) j++;
      if (j >= 0 && m[j] != null) d += `${d ? "L" : "M"}${xs(i).toFixed(1)} ${y(m[j]!).toFixed(1)}`;
    });
    return [n, d] as const;
  });

  // Markers: R = report, U = dividend ex-date, placed at the first bar on/after the event
  const marks = events.flatMap((e) => {
    const t = Date.parse(e.date);
    const i = pts.findIndex((p) => p.t >= t);
    return i < 0 || t < pts[0]!.t ? [] : [{ x: xs(i) / 10, e }];
  });

  const xfmt: Intl.DateTimeFormatOptions =
    range === "1d"
      ? { timeStyle: "short" }
      : ["1y", "3y", "5y", "10y", "all"].includes(range)
        ? { month: "short", year: "2-digit" }
        : { day: "numeric", month: "short" };
  const ticks = (n: number) => Array.from({ length: n + 1 }, (_, i) => i);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const f = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    const i = candle ? Math.min(pts.length - 1, Math.floor(f * pts.length)) : Math.round(f * (pts.length - 1));
    const p = pts[i]!;
    setCross(i);
    onHover({ p, extra: candle ? ` · Ö ${nf(p.open ?? p.close)} H ${nf(p.high ?? p.close)} L ${nf(p.low ?? p.close)}` : "" });
  };
  const leave = () => {
    setCross(null);
    onHover(null);
  };

  return (
    <>
      <div className="flex gap-2">
        <div className="min-w-0 flex-1">
          {/* biome-ignore lint/a11y/noStaticElementInteractions: pointer scrubber; the same data is in the readout above */}
          <div className={cn("relative touch-pan-y", up ? "text-buy" : "text-sell")} onPointerMove={move} onPointerLeave={leave}>
            <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className={cn("block w-full", PLOT_H)} role="img" aria-label="Kursutveckling">
              <defs>
                <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="currentColor" stopOpacity={0.22} />
                  <stop offset="1" stopColor="currentColor" stopOpacity={0} />
                </linearGradient>
              </defs>
              {ticks(NY).map((i) => (
                <L key={i} className="stroke-border" x1={0} x2={1000} y1={(i * 100) / NY} y2={(i * 100) / NY} />
              ))}
              {marks.map(({ x, e }) => (
                <L
                  key={`${e.kind}${e.date}`}
                  className={e.kind === "dividend" ? "stroke-ma20" : "stroke-muted-foreground"}
                  strokeDasharray="2 3"
                  opacity={0.5}
                  x1={x * 10}
                  x2={x * 10}
                  y1={0}
                  y2={100}
                />
              ))}
              {candle ? (
                pts.map((p, i) => {
                  const o = p.open ?? p.close,
                    cx = (i + 0.5) * w;
                  return (
                    <g key={p.t} className={p.close >= o ? "text-buy" : "text-sell"} stroke="currentColor" fill="currentColor">
                      <L x1={cx} x2={cx} y1={y(p.high ?? Math.max(o, p.close))} y2={y(p.low ?? Math.min(o, p.close))} />
                      {kind === "ohlc" ? (
                        <>
                          <L x1={(i + 0.1) * w} x2={cx} y1={y(o)} y2={y(o)} />
                          <L x1={cx} x2={(i + 0.9) * w} y1={y(p.close)} y2={y(p.close)} />
                        </>
                      ) : (
                        <rect
                          stroke="none"
                          x={(i + 0.15) * w}
                          y={y(Math.max(o, p.close))}
                          width={w * 0.7}
                          height={Math.max((Math.abs(p.close - o) / span) * 100, 0.4)}
                        />
                      )}
                    </g>
                  );
                })
              ) : (
                <>
                  <path d={`${lineD}L1000 100L0 100Z`} fill={`url(#${gid})`} />
                  <path
                    d={lineD}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </>
              )}
              {maPaths.map(
                ([n, d]) =>
                  d && <path key={n} d={d} fill="none" stroke={`var(--ma${n})`} strokeWidth={1.25} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />,
              )}
              <L stroke="currentColor" strokeDasharray="5 4" x1={0} x2={1000} y1={cur} y2={cur} />
            </svg>
            {marks.map(({ x, e }) => (
              <Tooltip key={`${e.kind}${e.date}`}>
                <TooltipTrigger
                  render={
                    <span
                      className={cn(
                        "absolute bottom-1 size-4 -translate-x-1/2 cursor-help rounded-full text-center text-[10px] leading-4 font-semibold text-white",
                        e.kind === "dividend" ? "bg-ma20" : "bg-muted-foreground",
                      )}
                      style={{ left: `${x}%` }}
                    />
                  }
                >
                  {e.kind === "report" ? "R" : "U"}
                </TooltipTrigger>
                <TooltipContent>
                  {e.date} · {e.label}
                </TooltipContent>
              </Tooltip>
            ))}
            {cross != null && (
              <i className="pointer-events-none absolute inset-y-0 w-0 border-l border-muted-foreground" style={{ left: `${xs(cross) / 10}%` }} />
            )}
          </div>
          <div className="mt-0.5 flex h-4 justify-between text-[11px] leading-4">
            {ticks(NX).map((i) => (
              <span key={i} className={cn(i % 2 === 1 && "max-sm:hidden")}>
                {new Date(pts[Math.round((i / NX) * (pts.length - 1))]!.t).toLocaleString("sv-SE", xfmt)}
              </span>
            ))}
          </div>
        </div>
        <div className={cn("relative w-13 flex-none text-right text-[11px]", PLOT_H)}>
          {ticks(NY).map((i) => (
            <span
              key={i}
              className={cn("absolute right-0", i === 0 ? "" : i === NY ? "-translate-y-full" : "-translate-y-1/2")}
              style={{ top: `${(i * 100) / NY}%` }}
            >
              {nf(hi - (span * i) / NY)}
            </span>
          ))}
          <b
            className={cn("absolute right-0 -translate-y-1/2 px-1 py-0.5 leading-none font-semibold text-card", up ? "bg-buy" : "bg-sell")}
            style={{ top: `${cur}%` }}
          >
            {nf(lastPt.close)}
          </b>
        </div>
      </div>
      <p className="mt-2">
        {daily.length > 0 &&
          MAS.map((n) => (
            <span key={n}>
              <b className="font-semibold" style={{ color: `var(--ma${n})` }}>
                MA {n}
              </b>
              {" · "}
            </span>
          ))}
        {marks.length > 0 && "R rapport · U utdelning · "}
        {day(raw[0]!.t)} – {day(lastPt.t)} · lägst {nf(lo)} · högst {nf(hi)} SEK
      </p>
    </>
  );
}
