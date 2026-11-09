import { cn } from "cn";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Label } from "../score";
import type { Row } from "../server";
import type { Portfolio } from "./api";
import { BG, LABELS, nf, pct, SV, scoreTone, sek, signed, stockHref, TEXT, tone } from "./format";
import { Panel, Pill } from "./parts";

const TOP = 5;

export function Dashboard({ rows, portfolio, canBuy, onBuy }: { rows: Row[]; portfolio: Portfolio | null; canBuy: boolean; onBuy: (r: Row) => void }) {
  const [filter, setFilter] = useState<Label | null>(null);
  const withDay = rows.filter((r) => r.change1d != null).sort((a, b) => b.change1d! - a.change1d!);
  return (
    <div className="flex flex-col gap-3">
      <Kpis rows={rows} />
      <div className="grid gap-3 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <ScoreHistogram rows={rows} />
        <SignalMix rows={rows} filter={filter} onFilter={setFilter} />
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Movers title="Dagens vinnare" list={withDay.filter((r) => r.change1d! > 0).slice(0, TOP)} />
        <Movers
          title="Dagens förlorare"
          list={withDay
            .filter((r) => r.change1d! < 0)
            .reverse()
            .slice(0, TOP)}
        />
        <Scatter rows={rows} />
      </div>
      {portfolio && <PortfolioPanel p={portfolio} />}
      <StockTable rows={rows} filter={filter} onFilter={setFilter} canBuy={canBuy} onBuy={onBuy} />
    </div>
  );
}

const count = (rows: Row[], l: Label) => rows.filter((r) => r.label === l).length;

function Kpis({ rows }: { rows: Row[] }) {
  const n = rows.length;
  const buys = count(rows, "buy");
  const avg = n ? rows.reduce((a, r) => a + r.score, 0) / n : 0;
  const up = rows.filter((r) => (r.change1d ?? 0) > 0).length;
  const items: [string, string, string, string?][] = [
    ["Bevakade aktier", String(n), ""],
    ["Köpsignaler", String(buys), TEXT.buy, `${Math.round((buys / n) * 100)}%`],
    ["Snittpoäng", nf(avg), TEXT[scoreTone(avg)]],
    ["Stiger idag", String(up), "", `av ${n}`],
  ];
  return (
    <Card size="sm">
      <dl className="grid grid-cols-2 gap-y-3 md:grid-cols-4 md:divide-x">
        {items.map(([k, v, cls, small]) => (
          <div key={k} className="px-4">
            <dt className="text-xs text-muted-foreground">{k}</dt>
            <dd className={cn("mt-0.5 font-heading text-2xl font-semibold tracking-tight", cls)}>
              {v}
              {small && <small className="ml-1.5 text-xs font-normal tracking-normal text-muted-foreground">{small}</small>}
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function ScoreHistogram({ rows }: { rows: Row[] }) {
  // 20 bins over [-1, 1]
  const bins = Array<number>(20).fill(0);
  for (const r of rows) bins[Math.min(19, Math.max(0, Math.floor((r.score + 1) * 10)))]! += 1;
  const top = Math.max(...bins, 1);
  return (
    <Panel title="Poängfördelning" note="Streckade linjer markerar köp-/säljgränserna">
      <div className="relative flex h-48 items-end gap-1 border-b">
        {bins.map((c, i) => {
          const mid = -1 + i * 0.1 + 0.05;
          return (
            <Tooltip key={mid}>
              <TooltipTrigger
                render={
                  <div
                    className={cn("relative min-h-0.5 flex-1 origin-bottom animate-grow hover:brightness-110", BG[scoreTone(mid)])}
                    style={{ height: `${(c / top) * 88}%`, animationDelay: `${i * 18}ms` }}
                  />
                }
              >
                {c > 0 && <span className="absolute inset-x-0 bottom-full pb-0.5 text-center text-[11px] text-muted-foreground">{c}</span>}
              </TooltipTrigger>
              <TooltipContent>
                {nf(mid - 0.05, 1)} till {nf(mid + 0.05, 1)}: {c} aktier
              </TooltipContent>
            </Tooltip>
          );
        })}
        {/* thresholds match defaultConfig ±0.3 */}
        <div className="pointer-events-none absolute inset-y-0 left-[35%] border-l border-dashed border-muted-foreground/50" />
        <div className="pointer-events-none absolute inset-y-0 left-[65%] border-l border-dashed border-muted-foreground/50" />
      </div>
      <div className="flex justify-between pt-1.5 text-[11px] text-muted-foreground">
        <span>−1 sälj</span>
        <span>0</span>
        <span>köp +1</span>
      </div>
    </Panel>
  );
}

function SignalMix({ rows, filter, onFilter }: { rows: Row[]; filter: Label | null; onFilter: (l: Label | null) => void }) {
  const n = rows.length;
  return (
    <Panel title="Signalfördelning" note="Klicka för att filtrera tabellen">
      <div className="mb-3 flex h-3 gap-0.5 overflow-hidden">
        {LABELS.map((l) => (
          <i key={l} className={cn("block transition-[flex-grow] duration-500", BG[l])} style={{ flexGrow: count(rows, l) }} />
        ))}
      </div>
      <ToggleGroup
        orientation="vertical"
        spacing={0}
        className="w-full"
        value={filter ? [filter] : []}
        onValueChange={(v) => onFilter((v[0] as Label | undefined) ?? null)}
      >
        {LABELS.map((l) => (
          <ToggleGroupItem key={l} value={l} className="w-full justify-start gap-2.5 text-sm">
            <span className={cn("size-2.5", BG[l])} />
            {SV[l]}
            <b className="ml-auto font-semibold">{count(rows, l)}</b>
            <span className="w-10 text-right text-muted-foreground">{n ? Math.round((count(rows, l) / n) * 100) : 0}%</span>
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Panel>
  );
}

function Movers({ title, list }: { title: string; list: Row[] }) {
  const max = Math.max(...list.map((r) => Math.abs(r.change1d!)), 1e-9);
  return (
    <Panel title={title} note="1 dag">
      {list.length === 0 ? (
        <p className="text-muted-foreground">Ingen data</p>
      ) : (
        <ol className="grid gap-2">
          {list.map((r) => {
            const c = r.change1d!;
            return (
              <li key={r.id} className={cn("grid grid-cols-[minmax(0,1fr)_76px] items-center gap-x-2.5 gap-y-1", TEXT[tone(c)])}>
                <a href={stockHref(r.id)} className="truncate font-medium text-foreground hover:underline">
                  {r.name}
                  <small className="ml-1.5 font-normal text-muted-foreground">{r.ticker}</small>
                </a>
                <span className="text-right font-semibold">{pct(c)}</span>
                <div className="col-span-full h-1 overflow-hidden bg-muted">
                  <i className="block h-full origin-left animate-fill bg-current" style={{ width: `${(Math.abs(c) / max) * 100}%` }} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

function Scatter({ rows }: { rows: Row[] }) {
  // score (x) vs 1-day change (y), y clipped to ±5%
  const pts = rows.filter((r) => r.change1d != null);
  return (
    <Panel title="Poäng mot idag" note="x: poäng · y: förändring 1 dag">
      <div className="relative min-h-56 flex-1 border-b border-l">
        <div className="absolute inset-y-0 left-1/2 w-px bg-border" />
        <div className="absolute inset-x-0 top-1/2 h-px bg-border" />
        {pts.map((r) => (
          <Tooltip key={r.id}>
            <TooltipTrigger
              render={
                // biome-ignore lint/a11y/useAnchorContent: labelled via aria-label
                <a
                  href={stockHref(r.id)}
                  aria-label={r.name}
                  className={cn("absolute -m-1 size-2 rounded-full ring-1 ring-card transition-transform hover:z-10 hover:scale-150", BG[r.label])}
                  style={{
                    left: `${((r.score + 1) / 2) * 100}%`,
                    top: `${50 - Math.max(-1, Math.min(1, r.change1d! / 0.05)) * 50}%`,
                  }}
                />
              }
            />
            <TooltipContent>
              {r.name}: poäng {nf(r.score)}, {pct(r.change1d!)}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </Panel>
  );
}

// Theme series colors, cycled for portfolio positions
const ALLOC = ["bg-primary", "bg-ma20", "bg-ma50", "bg-ma200"];

function PortfolioPanel({ p }: { p: Portfolio }) {
  const gain = p.total - p.startCash;
  const parts: [string, number, string][] = [
    ["Kontanter", p.cash, "bg-muted-foreground"],
    ...p.positions.map((x, i): [string, number, string] => [x.ticker, x.value, ALLOC[i % ALLOC.length]!]),
  ];
  return (
    <Panel title="Min virtuella portfölj" note={`Kontanter ${sek(p.cash)} SEK · Totalt ${sek(p.total)} SEK`}>
      <div className={cn("mb-1 font-heading text-2xl font-semibold tracking-tight", TEXT[tone(gain)])}>{signed(gain)} SEK sedan start</div>
      <div className="mt-1 mb-3 flex h-3 gap-0.5 overflow-hidden">
        {parts.map(([n, v, c]) => (
          <i key={n} title={`${n} ${sek(v)} SEK`} className={cn("block min-w-[3px]", c)} style={{ flexGrow: Math.max(v, 0) }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-xs text-muted-foreground">
        {parts.map(([n, v, c]) => (
          <span key={n} className="inline-flex items-center gap-1.5">
            <i className={cn("size-2", c)} />
            {n} {((v / p.total) * 100).toFixed(0)}%
          </span>
        ))}
      </div>
      {p.positions.length === 0 ? (
        <p className="py-6 text-muted-foreground">
          Inga innehav än. Tryck på <b>Köp</b> vid en aktie nedan (låtsaspengar, 100 000 SEK att börja med).
        </p>
      ) : (
        <Table className="mt-3">
          <TableHeader>
            <TableRow>
              <TableHead>Ticker</TableHead>
              <TableHead>Namn</TableHead>
              <TableHead className="text-right">Antal</TableHead>
              <TableHead className="text-right">Snittkurs</TableHead>
              <TableHead className="text-right">Kurs</TableHead>
              <TableHead className="text-right">Värde</TableHead>
              <TableHead className="text-right">V/F</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {p.positions.map((x) => (
              <TableRow key={x.id}>
                <TableCell className="font-semibold">{x.ticker}</TableCell>
                <TableCell>{x.name}</TableCell>
                <TableCell className="text-right">{x.shares}</TableCell>
                <TableCell className="text-right">{sek(x.avgCost)}</TableCell>
                <TableCell className="text-right">{sek(x.price)}</TableCell>
                <TableCell className="text-right">{sek(x.value)}</TableCell>
                <TableCell className={cn("text-right", TEXT[x.pnl >= 0 ? "buy" : "sell"])}>
                  {signed(x.pnl)} ({x.pnlPct >= 0 ? "+" : ""}
                  {(x.pnlPct * 100).toFixed(1)}%)
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <p className="mt-2 text-xs text-muted-foreground">Kurserna uppdateras när analysen körs.</p>
    </Panel>
  );
}

const COLS: { key?: keyof Row; label: string; num?: boolean }[] = [
  { key: "ticker", label: "Ticker" },
  { key: "name", label: "Namn" },
  { key: "price", label: "Kurs", num: true },
  { key: "change1d", label: "1d", num: true },
  { key: "label", label: "Signal" },
  { key: "score", label: "Poäng" },
  { key: "confidence", label: "Säkerhet", num: true },
  { label: "Varför" },
];

function StockTable({
  rows,
  filter,
  onFilter,
  canBuy,
  onBuy,
}: {
  rows: Row[];
  filter: Label | null;
  onFilter: (l: Label | null) => void;
  canBuy: boolean;
  onBuy: (r: Row) => void;
}) {
  const [sort, setSort] = useState<{ key: keyof Row; dir: number }>({ key: "score", dir: -1 });
  const shown = useMemo(
    () =>
      rows
        .filter((r) => !filter || r.label === filter)
        .sort((a, b) => {
          const x = a[sort.key] as string | number,
            y = b[sort.key] as string | number;
          return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
        }),
    [rows, filter, sort],
  );
  const sortBy = (key: keyof Row) => setSort((s) => ({ key, dir: key === s.key ? -s.dir : key === "ticker" || key === "name" ? 1 : -1 }));

  return (
    <Panel
      title="Alla aktier"
      action={
        <ToggleGroup
          variant="outline"
          size="sm"
          spacing={0}
          aria-label="Visa"
          value={[filter ?? "all"]}
          onValueChange={(v) => {
            const l = v[0] as Label | "all" | undefined;
            onFilter(!l || l === "all" ? null : l);
          }}
        >
          <ToggleGroupItem value="all">Alla</ToggleGroupItem>
          {LABELS.map((l) => (
            <ToggleGroupItem key={l} value={l}>
              {SV[l]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      }
    >
      <Table>
        <TableHeader>
          <TableRow>
            {COLS.map((c) => (
              <TableHead
                key={c.label}
                className={cn(c.num && "text-right")}
                aria-sort={c.key && c.key === sort.key ? (sort.dir > 0 ? "ascending" : "descending") : undefined}
              >
                {c.key ? (
                  <button
                    type="button"
                    onClick={() => sortBy(c.key!)}
                    className={cn("inline-flex items-center gap-1 hover:text-foreground", c.key === sort.key ? "text-foreground" : "text-muted-foreground")}
                  >
                    {c.label}
                    {c.key === sort.key && (sort.dir > 0 ? <ArrowUpIcon className="size-3" /> : <ArrowDownIcon className="size-3" />)}
                  </button>
                ) : (
                  <span className="text-muted-foreground">{c.label}</span>
                )}
              </TableHead>
            ))}
            {canBuy && <TableHead />}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((r) => (
            <TableRow
              key={r.id}
              className="cursor-pointer"
              onClick={(ev) => {
                if (!(ev.target as HTMLElement).closest("button, a")) location.hash = stockHref(r.id);
              }}
            >
              <TableCell className="font-semibold">
                <a href={stockHref(r.id)} className="hover:underline">
                  {r.ticker}
                </a>
              </TableCell>
              <TableCell className="max-w-60 truncate" title={r.name}>
                {r.name}
              </TableCell>
              <TableCell className="text-right">{r.price == null ? "–" : nf(r.price)}</TableCell>
              <TableCell className={cn("text-right", r.change1d != null && TEXT[tone(r.change1d)])}>{r.change1d == null ? "–" : pct(r.change1d)}</TableCell>
              <TableCell>
                <Pill tone={r.label}>{SV[r.label]}</Pill>
              </TableCell>
              <TableCell className={TEXT[r.label]}>
                <div className="grid min-w-44 grid-cols-[1fr_44px] items-center gap-2">
                  <div className="relative h-1.5 bg-muted after:absolute after:inset-y-[-2px] after:left-1/2 after:w-px after:bg-muted-foreground/40">
                    <i className="absolute inset-y-0 bg-current" style={{ [r.score >= 0 ? "left" : "right"]: "50%", width: `${Math.abs(r.score) * 50}%` }} />
                  </div>
                  <b className="text-right font-semibold">{nf(r.score)}</b>
                </div>
              </TableCell>
              <TableCell className="text-right">{Math.round(r.confidence * 100)}%</TableCell>
              <TableCell className="max-w-105 min-w-60 truncate text-xs text-muted-foreground" title={r.reasons.join(" · ")}>
                {r.reasons.join(" · ")}
              </TableCell>
              {canBuy && (
                <TableCell>
                  {r.price != null && (
                    <Button size="xs" variant="outline" onClick={() => onBuy(r)}>
                      Köp
                    </Button>
                  )}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Panel>
  );
}
