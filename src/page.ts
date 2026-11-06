import { macd, rsi } from "./indicators";
import type { Row } from "./server";
import { heikinAshi, renko, type Pt } from "./bars";
import { sma } from "./sma";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const tbody = $("table").querySelector("tbody")!;
let rows: Row[] = [];
let sortKey: keyof Row = "score";
let sortDir = -1;
let user: string | null = null;

const sek = (n: number) => n.toLocaleString("sv-SE", { maximumFractionDigits: 2 });
// One Swedish number format (decimal comma) for every figure
const nf = (n: number, d = 2) => n.toLocaleString("sv-SE", { minimumFractionDigits: d, maximumFractionDigits: d });
const px = nf;
const pct = (c: number) => `${c > 0 ? "+" : ""}${nf(c * 100)}%`;
const tone = (n: number) => (n > 0 ? "buy" : n < 0 ? "sell" : "flat"); // a zero move is neither
const SV = { buy: "Köp", hold: "Håll", sell: "Sälj" } as const; // display only; data keys stay English
const signed = (n: number) => (n > 0 ? "+" : "") + sek(n);

async function api(url: string, body?: unknown) {
  const res = await fetch(
    url,
    body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

function showPortfolio(p: any) {
  const gain = p.total - p.startCash;
  $("psum").textContent = `Kontanter ${sek(p.cash)} SEK · Totalt ${sek(p.total)} SEK`;
  $("ppl").textContent = `${signed(gain)} SEK sedan start`;
  $("ppl").className = `pl ${tone(gain)}`;
  const parts: [string, number, string][] = [
    ["Kontanter", p.cash, "var(--dim)"],
    ...p.positions.map((x: any, i: number): [string, number, string] => [x.ticker, x.value, ALLOC[i % ALLOC.length]!]),
  ];
  $("alloc").replaceChildren(
    ...parts.map(([n, v, c]) => Object.assign(document.createElement("i"), { title: `${n} ${sek(v)} SEK`, style: `flex:${Math.max(v, 0)};background:${c}` })),
  );
  $("alegend").replaceChildren(
    ...parts.map(([n, v, c]) => Object.assign(document.createElement("span"), { textContent: `${n} ${((v / p.total) * 100).toFixed(0)}%`, style: `--c:${c}` })),
  );
  $("pempty").hidden = p.positions.length > 0;
  $("ptable").hidden = p.positions.length === 0;
  const body = $("ptable").querySelector("tbody")!;
  body.replaceChildren();
  for (const x of p.positions) {
    const tr = body.insertRow();
    cell(tr, x.ticker);
    cell(tr, x.name);
    cell(tr, String(x.shares), "num");
    cell(tr, sek(x.avgCost), "num");
    cell(tr, sek(x.price), "num");
    cell(tr, sek(x.value), "num");
    cell(tr, `${signed(x.pnl)} (${x.pnlPct >= 0 ? "+" : ""}${(x.pnlPct * 100).toFixed(1)}%)`, `num ${x.pnl >= 0 ? "buy" : "sell"}`);
  }
}

async function setUser(name: string | null) {
  user = name;
  $("auth").hidden = !!name;
  $("signin").hidden = !!name;
  $("account").hidden = !name;
  $("portfolio").hidden = !name;
  $("buycol").hidden = !name;
  $("who").textContent = name ?? "";
  if (name) showPortfolio(await api("/api/portfolio"));
  render();
}

async function buyStock(r: Row) {
  const dlg = $<HTMLDialogElement>("buydlg");
  $("bt").textContent = `Köp ${r.name}`;
  $("bp").textContent = `${px(r.price!)} SEK per aktie. Hur många aktier?`;
  $<HTMLInputElement>("bn").value = "1";
  dlg.returnValue = "";
  dlg.showModal();
  await new Promise((done) => dlg.addEventListener("close", done, { once: true }));
  const n = Number($<HTMLInputElement>("bn").value);
  if (dlg.returnValue !== "ok" || !n) return;
  try {
    showError("");
    showPortfolio(await api("/api/buy", { id: r.id, shares: n }));
  } catch (e) {
    showError(`Köpet misslyckades: ${(e as Error).message}`);
  }
}

$("bcancel").addEventListener("click", () => $<HTMLDialogElement>("buydlg").close());

for (const id of ["login", "register"]) {
  $(id).addEventListener("click", async (ev) => {
    if (id === "login") ev.preventDefault();
    const form = $<HTMLFormElement>("auth");
    if (!form.reportValidity()) return;
    try {
      showError("");
      await setUser((await api(`/api/${id}`, { username: $<HTMLInputElement>("user").value, password: $<HTMLInputElement>("pass").value })).username);
      form.reset();
    } catch (e) {
      showError((e as Error).message);
    }
  });
}
$("logout").addEventListener("click", async () => {
  await api("/api/logout", {});
  await setUser(null);
});

function cell(tr: HTMLTableRowElement, text: string, cls = "") {
  const td = tr.insertCell();
  td.textContent = text; // never innerHTML: names come from outside
  if (cls) td.className = cls;
  return td;
}

function render() {
  const f = $<HTMLSelectElement>("filter").value;
  document.querySelectorAll<HTMLElement>("#mix button").forEach((b) => {
    b.setAttribute("aria-pressed", String(b.dataset.l === f));
  });
  const shown = rows
    .filter((r) => !f || r.label === f)
    .sort((a, b) => {
      const x = a[sortKey] as string | number,
        y = b[sortKey] as string | number;
      return (x < y ? -1 : x > y ? 1 : 0) * sortDir;
    });
  document.querySelectorAll<HTMLElement>("th[data-key]").forEach((th) => {
    th.setAttribute("aria-sort", th.dataset.key !== sortKey ? "none" : sortDir > 0 ? "ascending" : "descending");
  });
  tbody.replaceChildren();
  for (const r of shown) {
    const tr = tbody.insertRow();
    tr.addEventListener("click", (ev) => {
      if (!(ev.target as HTMLElement).closest("button")) location.hash = `#/stock/${r.id}`;
    });
    cell(tr, r.ticker, "tk");
    cell(tr, r.name, "nmc").title = r.name;
    cell(tr, r.price == null ? "–" : px(r.price), "num");
    const d = r.change1d;
    cell(tr, d == null ? "–" : pct(d), `num ${d == null ? "" : tone(d)}`);
    cell(tr, "", r.label).append(Object.assign(document.createElement("span"), { className: "pill", textContent: SV[r.label] }));
    const sc = cell(tr, "", `scorec ${r.label}`);
    const w = Math.abs(r.score) * 50;
    sc.innerHTML = `<div class="sc"><div class="rail"><i style="${r.score >= 0 ? "left:50%" : `right:50%`};width:${w}%"></i></div><b>${nf(r.score)}</b></div>`; // numbers only
    cell(tr, `${Math.round(r.confidence * 100)}%`, "num");
    cell(tr, r.reasons.join(" · "), "reasons");
    if (user && r.price != null) {
      const b = document.createElement("button");
      b.textContent = "Köp";
      b.addEventListener("click", () => buyStock(r));
      cell(tr, "").append(b);
    } else cell(tr, "");
  }
}

document.querySelectorAll<HTMLElement>("th[data-key]").forEach((th) => {
  th.addEventListener("click", () => {
    const k = th.dataset.key as keyof Row;
    sortDir = k === sortKey ? -sortDir : k === "ticker" || k === "name" ? 1 : -1;
    sortKey = k;
    render();
  });
});
$("filter").addEventListener("change", render);
$("search").addEventListener("submit", (e) => {
  e.preventDefault();
  const q = $<HTMLInputElement>("q").value.trim().toLowerCase();
  const r = q && (rows.find((x) => `${x.ticker} · ${x.name}`.toLowerCase() === q || x.ticker.toLowerCase() === q) ?? rows.find((x) => `${x.ticker} ${x.name}`.toLowerCase().includes(q)));
  if (r) location.hash = `#/stock/${encodeURIComponent(r.id)}`;
});
$("q").addEventListener("change", () => $<HTMLFormElement>("search").requestSubmit()); // fires on datalist pick

type Data = { rows: Row[]; lastScanned: string | null };
const TOP = 5;

function movers(id: string, list: Row[]) {
  const ol = $(id);
  ol.replaceChildren();
  if (list.length === 0) ol.innerHTML = '<li class="none">Ingen data</li>'; // static string, no external input
  const max = Math.max(...list.map((r) => Math.abs(r.change1d!)), 1e-9);
  for (const r of list) {
    const li = document.createElement("li");
    const c = r.change1d!;
    li.className = c >= 0 ? "buy" : "sell";
    const nm = document.createElement("span");
    nm.className = "nm";
    nm.textContent = r.name;
    const t = document.createElement("small");
    t.textContent = r.ticker;
    nm.append(t);
    const p = document.createElement("span");
    p.className = "pct";
    p.textContent = pct(c);
    const track = document.createElement("div");
    track.className = "track";
    track.innerHTML = `<i style="width:${(Math.abs(c) / max) * 100}%"></i>`; // number only
    li.append(nm, p, track);
    ol.append(li);
  }
}

const LABELS = ["buy", "hold", "sell"] as const;

function charts() {
  const n = rows.length;
  const count = (l: string) => rows.filter((r) => r.label === l).length;
  const avg = n ? rows.reduce((a, r) => a + r.score, 0) / n : 0;
  const up = rows.filter((r) => (r.change1d ?? 0) > 0).length;
  const kpi = (k: string, v: string, cls = "", small = "") => `<div><dt>${k}</dt><dd class="${cls}">${v}<small>${small}</small></dd></div>`;
  $("kpis").innerHTML = // numbers and fixed strings only
    kpi("Bevakade aktier", String(n)) +
    kpi("Köpsignaler", String(count("buy")), "buy", `${Math.round((count("buy") / n) * 100)}%`) +
    kpi("Snittpoäng", nf(avg), avg >= 0.3 ? "buy" : avg <= -0.3 ? "sell" : "hold") +
    kpi("Stiger idag", String(up), "", `av ${n}`);

  // histogram, 20 bins over [-1, 1]
  const bins = Array<number>(20).fill(0);
  for (const r of rows) bins[Math.min(19, Math.max(0, Math.floor((r.score + 1) * 10)))]! += 1;
  const top = Math.max(...bins, 1);
  $("hist").innerHTML =
    bins
      .map((c, i) => {
        const mid = -1 + i * 0.1 + 0.05;
        const lab = mid >= 0.3 ? "buy" : mid <= -0.3 ? "sell" : "hold";
        return `<div class="bar ${lab}" style="height:${(c / top) * 88}%;animation-delay:${i * 18}ms" title="${(mid - 0.05).toFixed(1)} till ${(mid + 0.05).toFixed(1)}: ${c} aktier">${c ? `<span>${c}</span>` : ""}</div>`;
      })
      .join("") + '<div class="thr" style="left:65%"></div><div class="thr" style="left:35%"></div>'; // numbers only; thresholds match defaultConfig ±0.3

  // signal mix
  const f = $<HTMLSelectElement>("filter").value;
  $("mixbar").innerHTML = LABELS.map((l) => `<i class="dot-${l}" style="flex:${count(l)};background:var(--${l})"></i>`).join("");
  $("mix").innerHTML = LABELS.map(
    (l) =>
      `<button type="button" data-l="${l}" aria-pressed="${f === l}"><span class="dot" style="background:var(--${l})"></span>${SV[l]}<b>${count(l)}</b><em>${n ? Math.round((count(l) / n) * 100) : 0}%</em></button>`,
  ).join("");

  // scatter: score (x) vs 1-day change (y), y clipped to ±5%
  const pts = rows.filter((r) => r.change1d != null);
  $("scatter").replaceChildren(
    ...pts.map((r) => {
      const el = document.createElement("i");
      el.className = r.label;
      el.title = `${r.name}: poäng ${nf(r.score)}, ${pct(r.change1d!)}`;
      el.style.left = `${((r.score + 1) / 2) * 100}%`;
      el.style.top = `${50 - Math.max(-1, Math.min(1, r.change1d! / 0.05)) * 50}%`;
      return el;
    }),
  );
}

$("mix").addEventListener("click", (ev) => {
  const l = (ev.target as HTMLElement).closest<HTMLElement>("button")?.dataset.l;
  if (!l) return;
  const sel = $<HTMLSelectElement>("filter");
  sel.value = sel.value === l ? "" : l;
  render();
});

function show(data: Data) {
  rows = data.rows;
  $("qlist").replaceChildren(...rows.map((r) => Object.assign(document.createElement("option"), { value: `${r.ticker} · ${r.name}` })));
  const withDay = rows.filter((r) => r.change1d != null).sort((a, b) => b.change1d! - a.change1d!);
  movers("winners", withDay.filter((r) => r.change1d! > 0).slice(0, TOP));
  movers(
    "losers",
    withDay
      .filter((r) => r.change1d! < 0)
      .reverse()
      .slice(0, TOP),
  );
  $("empty").hidden = rows.length > 0;
  $("dash").hidden = rows.length === 0;
  charts();
  $("table").hidden = rows.length === 0;
  render();
  route();
}

// Detail view lives at #/stock/<id>; hides the dashboard while open.
function route() {
  const id = /^#\/stock\/(.+)$/.exec(location.hash)?.[1];
  const r = id && rows.find((x) => x.id === decodeURIComponent(id));
  $("detail").hidden = !r;
  $("dash").hidden = !!r || rows.length === 0;
  if (!r) return;
  const dash = (n: number | null, f: (n: number) => string) => (n == null ? "–" : f(n));
  const chg = (n: number | null) => `<dd class="${n == null ? "" : tone(n)}">${dash(n, pct)}</dd>`;
  $("dname").textContent = `${r.name} · ${r.ticker}`;
  const chip = $("dpc");
  $("dpv").textContent = r.price == null ? "–" : px(r.price);
  $("dpd").textContent = "Senaste kurs";
  chip.textContent = r.change1d == null ? "" : `${pct(r.change1d)} idag`;
  chip.className = `chip ${tone(r.change1d ?? 0)}`;
  $("dsig").innerHTML = `<span class="pill ${r.label}">${SV[r.label]}</span> poäng ${nf(r.score)} · säkerhet ${Math.round(r.confidence * 100)}%`; // fixed strings and numbers only
  const fig = (k: string, v: string) => `<div><dt>${k}</dt>${v.startsWith("<dd") ? v : `<dd>${v}</dd>`}</div>`;
  $("dfig").innerHTML = // numbers only
    fig("Kurs (SEK)", dash(r.price, px)) +
    fig("1 dag", chg(r.change1d)) +
    fig("3 mån", chg(r.change3m)) +
    fig("6 mån", chg(r.change6m)) +
    fig("1 år", chg(r.change1y)) +
    fig(
      "P/E",
      dash(r.pe, (n) => String(n)),
    ) +
    fig(
      "P/B",
      dash(r.pb, (n) => String(n)),
    ) +
    fig(
      "Direktavkastning",
      dash(r.dividendYield, (n) => `${nf(n * 100)}%`),
    ) +
    fig("Mot 200-dagarssnitt", chg(r.sma200Distance));
  $("dwhy").textContent = `Varför: ${r.reasons.join(" · ") || "ingen data"}`;
  drawChart(r.id);
  drawSignals(r.id);
  drawInfo(r.id);
  scrollTo(0, 0);
}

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
let range = "ytd";
// Theme series colors, cycled for portfolio positions
const ALLOC = ["var(--accent)", "var(--buy)", "var(--ma20)", "var(--ma50)", "var(--ma200)"];
const MAS = [20, 50, 200];
let kind: "line" | "candle" | "ohlc" | "ha" | "renko" = "line";
function ranges(id: string) {
  $("dtype").innerHTML = [
    ["line", "Linje"],
    ["candle", "Candlesticks"],
    ["ohlc", "OHLC"],
    ["ha", "Heikin Ashi"],
    ["renko", "Renko"],
  ]
    .map(([k, l]) => `<button data-k="${k}" aria-pressed="${k === kind}">${l}</button>`)
    .join(""); // fixed strings only
  $("dtype").onclick = (e) => {
    const k = (e.target as HTMLElement).dataset.k;
    if (k) {
      kind = k as typeof kind;
      drawChart(id);
    }
  };
  $("dranges").innerHTML = RANGES.map(([k, l]) => `<button data-r="${k}" aria-pressed="${k === range}">${l}</button>`).join(""); // fixed strings only
  $("dranges").onclick = (e) => {
    const k = (e.target as HTMLElement).dataset.r;
    if (k) {
      range = k;
      drawChart(id);
    }
  };
}

async function drawChart(id: string) {
  ranges(id);
  const el = $("dchart");
  el.className = "note";
  el.textContent = "Laddar kurs…";
  const k = range;
  try {
    const get = (r: string): Promise<Pt[]> => api(`/api/chart/${encodeURIComponent(id)}?range=${r}`);
    // Moving averages are over daily closes, so they always come from the 5y daily series (so the long ones have enough history even on short ranges). A failure only drops the lines.
    const [raw, daily, events] = await Promise.all([
      get(range),
      get("5y").catch(() => [] as Pt[]),
      getInfo(id).then((i): { date: string; kind: "report" | "dividend"; label: string }[] => i.events ?? []).catch(() => []), // markers are optional
    ]);
    if (!location.hash.endsWith(encodeURIComponent(id)) || k !== range) return; // user navigated away or picked another range while loading
    if (raw.length < 2) {
      el.textContent = "Ingen kursdata";
      return;
    }
    const candle = kind !== "line"; // bar-based chart
    const pts: Pt[] = kind === "ha" ? heikinAshi(raw) : kind === "renko" ? renko(raw) : raw;
    if (pts.length < 2) {
      el.textContent = "För lite kursrörelse för diagrammet";
      return;
    }
    const lo = Math.min(...pts.map((p) => (candle ? (p.low ?? p.close) : p.close))),
      hi = Math.max(...pts.map((p) => (candle ? (p.high ?? p.close) : p.close))),
      span = hi - lo || 1;
    const y = (v: number) => (100 - ((v - lo) / span) * 100).toFixed(1);
    const w = 1000 / pts.length;
    const lineD = pts.map((p, i) => `${i ? "L" : "M"}${((i / (pts.length - 1)) * 1000).toFixed(1)} ${y(p.close)}`).join("");
    const shape = candle
      ? pts
          .map((p, i) => {
            const o = p.open ?? p.close,
              cx = ((i + 0.5) * w).toFixed(1),
              cls = p.close >= o ? "up" : "dn";
            const h = Math.max((Math.abs(p.close - o) / span) * 100, 0.4).toFixed(1);
            if (kind === "ohlc") {
              const t = (v: number) => y(v);
              return (
                `<g class="${cls}"><line x1="${cx}" x2="${cx}" y1="${t(p.high ?? Math.max(o, p.close))}" y2="${t(p.low ?? Math.min(o, p.close))}"/>` +
                `<line x1="${((i + 0.1) * w).toFixed(1)}" x2="${cx}" y1="${t(o)}" y2="${t(o)}"/><line x1="${cx}" x2="${((i + 0.9) * w).toFixed(1)}" y1="${t(p.close)}" y2="${t(p.close)}"/></g>`
              );
            }
            return (
              `<g class="${cls}"><line x1="${cx}" x2="${cx}" y1="${y(p.high ?? Math.max(o, p.close))}" y2="${y(p.low ?? Math.min(o, p.close))}"/>` +
              `<rect x="${((i + 0.15) * w).toFixed(1)}" y="${y(Math.max(o, p.close))}" width="${(w * 0.7).toFixed(1)}" height="${h}"/></g>`
            );
          })
          .join("")
      : `<defs><linearGradient id="ag" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>` +
        `<path class="area" d="${lineD}L1000 100L0 100Z"/><path d="${lineD}"/>`;
    const cur = Math.min(100, Math.max(0, Number(y(raw.at(-1)!.close)))); // clamp: Renko/Heikin Ashi ranges can miss the real price
    const xs = (i: number) => (candle ? (i + 0.5) * w : (i / (pts.length - 1)) * 1000);
    const dc = daily.map((p) => p.close);
    const lines = MAS.map((n) => {
      const m = sma(dc, n);
      let j = -1,
        d = ""; // j: latest daily candle at or before the point's time; flat across intraday points
      pts.forEach((p, i) => {
        while (j + 1 < daily.length && daily[j + 1]!.t <= p.t) j++;
        if (j >= 0 && m[j] != null) d += `${d ? "L" : "M"}${xs(i).toFixed(1)} ${y(m[j]!)}`;
      });
      return d ? `<path class="ma" style="stroke:var(--ma${n})" d="${d}"/>` : "";
    }).join("");
    const legend = daily.length ? MAS.map((n) => `<b style="color:var(--ma${n})">MA ${n}</b>`).join(" · ") + " · " : "";
    const day = (t: number) =>
      new Date(t).toLocaleString("sv-SE", range === "1d" || range === "1w" ? { dateStyle: "short", timeStyle: "short" } : { dateStyle: "short" });
    const NY = 10, NX = 10; // intervals; shortcut: fixed counts, tune per viewport if labels collide
    const yt = Array.from({ length: NY + 1 }, (_, i) => i), xt = Array.from({ length: NX + 1 }, (_, i) => i);
    const xfmt: Intl.DateTimeFormatOptions =
      range === "1d"
        ? { timeStyle: "short" }
        : ["1y", "3y", "5y", "10y", "all"].includes(range)
          ? { month: "short", year: "2-digit" }
          : { day: "numeric", month: "short" };
    // Markers: R = report, U = dividend ex-date, placed at the first bar on/after the event.
    const marks = events.flatMap((e) => {
      const t = Date.parse(e.date);
      const i = pts.findIndex((p) => p.t >= t);
      return i < 0 || t < pts[0]!.t ? [] : [{ x: xs(i) / 10, e }];
    });
    const markers = marks
      .map(({ x, e }) => `<i class="ev ${e.kind}" style="left:${x.toFixed(2)}%" title="${esc(`${e.date} · ${e.label}`)}">${e.kind === "report" ? "R" : "U"}</i>`)
      .join("");
    const evLines = marks.map(({ x, e }) => `<line class="evl ${e.kind}" x1="${x * 10}" x2="${x * 10}" y1="0" y2="100"/>`).join("");
    const xlab = (t: number) => new Date(t).toLocaleString("sv-SE", xfmt);
    el.className = `note ${raw.at(-1)!.close >= raw[0]!.close ? "buy" : "sell"}`;
    el.innerHTML =
      `<div class="cw"><div class="cy">${yt.map((i) => `<span style="top:${(i * 100) / NY}%">${nf(hi - (span * i) / NY)}</span>`).join("")}<b style="top:${cur}%"><i>${nf(raw.at(-1)!.close)}</i></b></div>` +
      `<div class="cb"><svg viewBox="0 0 1000 100" preserveAspectRatio="none">${yt.map((i) => `<line class="gl" x1="0" x2="1000" y1="${(i * 100) / NY}" y2="${(i * 100) / NY}"/>`).join("")}${evLines}${shape}${lines}<line class="cp" x1="0" x2="1000" y1="${cur}" y2="${cur}"/></svg>${markers}` +
      `<div class="cx">${xt.map((i) => `<span>${xlab(pts[Math.round((i / NX) * (pts.length - 1))]!.t)}</span>`).join("")}</div></div></div>` + // numbers and dates only
      `<small class="sub">${legend}${marks.length ? "R rapport · U utdelning · " : ""}${day(raw[0]!.t)} – ${day(raw.at(-1)!.t)} · lägst ${nf(lo)} · högst ${nf(hi)} SEK</small>`; // numbers and dates only

    // Scrubber: the big price readout follows the pointer, resets when it leaves.
    const last = raw.at(-1)!;
    const readout = (p: Pt, extra = "") => {
      const c = p.close / raw[0]!.close - 1;
      $("dpv").textContent = px(p.close);
      $("dpd").textContent = `${day(p.t)}${extra}`;
      $("dpc").textContent = pct(c);
      $("dpc").className = `chip ${tone(c)}`;
    };
    const cb = el.querySelector<HTMLElement>(".cb")!;
    const cross = Object.assign(document.createElement("i"), { className: "cross", hidden: true });
    cb.append(cross);
    cb.onpointermove = (e) => {
      const box = cb.querySelector("svg")!.getBoundingClientRect();
      const f = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
      const i = candle ? Math.min(pts.length - 1, Math.floor(f * pts.length)) : Math.round(f * (pts.length - 1));
      const p = pts[i]!;
      cross.hidden = false;
      cross.style.left = `${xs(i) / 10}%`;
      readout(p, candle ? ` · Ö ${nf(p.open ?? p.close)} H ${nf(p.high ?? p.close)} L ${nf(p.low ?? p.close)}` : "");
    };
    cb.onpointerleave = () => {
      cross.hidden = true;
      readout(last);
    };
    readout(last);
  } catch (e) {
    el.textContent = `Kursdata saknas: ${(e as Error).message}`;
  }
}
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Sectors, top 10 owners, YTD reports and news. Everything from Avanza is escaped; links are https-only (checked server-side).
const infoCache = new Map<string, Promise<any>>(); // chart markers and info panel share one request
function getInfo(id: string): Promise<any> {
  let p = infoCache.get(id);
  if (!p) {
    p = api(`/api/info/${encodeURIComponent(id)}`);
    p.catch(() => infoCache.delete(id));
    infoCache.set(id, p);
  }
  return p;
}
async function drawInfo(id: string) {
  const el = $("dinfo");
  el.innerHTML = "";
  try {
    const i: {
      sectors: string[];
      owners: { name: string; pct: number }[];
      ownersUpdated: string | null;
      news: { t: number; headline: string; source: string; url: string | null }[];
      reports: { period: string; date: string; reportUrl: string | null; callUrl: string | null }[];
    } = await getInfo(id);
    if (!location.hash.endsWith(encodeURIComponent(id))) return;
    const link = (u: string | null, t: string) => (u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${t}</a>` : "");
    const empty = (t: string) => `<p class="sub">${t}</p>`;
    const top = i.owners[0]?.pct || 1;
    const owners = i.owners.length
      ? `<ol class="owners">${i.owners.map((o) => `<li><span>${esc(o.name)}</span><b>${nf(o.pct)}%</b><i style="width:${(o.pct / top) * 100}%"></i></li>`).join("")}</ol>`
      : empty("Ingen ägardata");
    const reports = i.reports.length
      ? `<ul class="list">${i.reports
          .map(
            (r) =>
              `<li><span>${esc(r.period)} <small class="sub">${esc(r.date)}</small></span><span>${link(r.reportUrl, "Rapport")} ${link(r.callUrl, "Telefonmöte")}</span></li>`,
          )
          .join("")}</ul>`
      : empty("Inga rapporter hittills i år");
    const news = i.news.length
      ? `<ul class="list news">${i.news
          .map(
            (n) =>
              `<li>${link(n.url, esc(n.headline)) || esc(n.headline)}<small class="sub">${new Date(n.t).toLocaleDateString("sv-SE")} · ${esc(n.source)}</small></li>`,
          )
          .join("")}</ul>`
      : empty("Inga nyheter");
    $("dname").insertAdjacentHTML("beforeend", i.sectors.map((s) => ` <span class="pill flat">${esc(s)}</span>`).join("")); // escaped
    el.innerHTML = // all Avanza strings escaped above
      `<section><h3>Största ägare</h3>${owners}${i.ownersUpdated ? `<small class="sub">Uppdaterad ${esc(i.ownersUpdated)}</small>` : ""}</section>` +
      `<section><h3>Rapporter i år</h3>${reports}</section>` +
      `<section><h3>Senaste nyheter</h3>${news}</section>`;
  } catch {
    el.innerHTML = "";
  }
}

// RSI / MACD / volume cards, computed from the 5y daily series.
async function drawSignals(id: string) {
  const el = $("dsigs");
  el.innerHTML = "";
  try {
    const d: { close: number; open: number | null; volume: number | null }[] = await api(`/api/chart/${encodeURIComponent(id)}?range=5y`);
    if (!location.hash.endsWith(encodeURIComponent(id))) return;
    const closes = d.map((p) => p.close);
    const r = rsi(closes);
    const m = macd(closes);
    const vols = d.map((p) => p.volume).filter((v): v is number => v != null);
    const avg = vols.length > 20 ? vols.slice(-21, -1).reduce((a, b) => a + b, 0) / 20 : null;
    const lastV = d.at(-1)?.volume ?? null;
    const ratio = avg && lastV != null ? lastV / avg : null;
    const up = d.length > 1 && closes.at(-1)! >= closes.at(-2)!;
    const card = (title: string, cls: string, status: string, value: string, sub: string) =>
      `<div class="sigcard"><span class="sub">${title}</span><b class="${cls}">${value}</b><span class="pill ${cls}">${status}</span><small class="sub">${sub}</small></div>`;
    const na = (t: string) => card(t, "flat", "Ingen data", "–", "För kort kurshistorik");
    el.innerHTML = // fixed strings and numbers only
      (r == null
        ? na("RSI (14)")
        : card(
            "RSI (14)",
            r < 30 ? "buy" : r > 70 ? "sell" : "flat",
            r < 30 ? "Översåld" : r > 70 ? "Överköpt" : "Neutral",
            nf(r),
            "Under 30 översåld, över 70 överköpt",
          )) +
      (m == null
        ? na("MACD (12, 26, 9)")
        : card(
            "MACD (12, 26, 9)",
            m.hist >= 0 ? "buy" : "sell",
            m.prevHist < 0 && m.hist >= 0 ? "Köpkorsning" : m.prevHist >= 0 && m.hist < 0 ? "Säljkorsning" : m.hist >= 0 ? "Positiv" : "Negativ",
            nf(m.line),
            `Signal ${nf(m.signal)} · histogram ${nf(m.hist)}`,
          )) +
      (ratio == null
        ? na("Volym")
        : card(
            "Volym",
            ratio >= 1.5 ? (up ? "buy" : "sell") : "flat",
            ratio >= 1.5 ? "Hög" : ratio < 0.5 ? "Låg" : "Normal",
            `${nf(ratio)}×`,
            `${Math.round(lastV!).toLocaleString("sv-SE")} st mot snitt ${Math.round(avg!).toLocaleString("sv-SE")} (20 dagar)`,
          ));
  } catch {
    el.innerHTML = "";
  }
}
addEventListener("hashchange", route);

function showError(msg: string) {
  $("error").hidden = !msg;
  $("error").textContent = msg;
}

$("scan").addEventListener("click", async () => {
  const btn = $<HTMLButtonElement>("scan");
  btn.disabled = true;
  btn.textContent = "Analyserar…";
  showError("");
  try {
    const res = await fetch("/api/scan", { method: "POST" });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
    show(body);
  } catch (e) {
    showError(`Analysen misslyckades: ${(e as Error).message}. Visar tidigare data.`);
  } finally {
    btn.disabled = false;
    btn.textContent = "Kör analys";
  }
});

show(await (await fetch("/api/stocks")).json());
const me = await fetch("/api/me");
if (me.ok) await setUser((await me.json()).username);
