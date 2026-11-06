export type StockFigures = {
  id: string;
  name: string;
  ticker: string;
  price: number | null; // last traded, SEK
  pe: number | null;
  pb: number | null;
  dividendYield: number | null; // fraction: 0.04 = 4%
  change1d: number | null; // today, fraction
  change3m: number | null; // fractions
  change6m: number | null;
  change1y: number | null;
  sma200Distance: number | null; // price vs 200-day average, 0.1 = 10% above
};

export type Label = "buy" | "hold" | "sell";
export type ScoreResult = { score: number; label: Label; reasons: string[]; confidence: number };

export const defaultConfig = {
  weights: { valuation: 0.4, momentum: 0.4, quality: 0.2 },
  buyAt: 0.3,
  sellAt: -0.3,
};
export type ScoreConfig = typeof defaultConfig;

const clamp = (x: number) => Math.max(-1, Math.min(1, x));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

type Signal = { value: number; reasons: string[] } | null;

function valuation(f: StockFigures): Signal {
  const parts: number[] = [];
  const reasons: string[] = [];
  if (f.pe != null) {
    if (f.pe <= 0) {
      parts.push(-1);
      reasons.push("förlustbringande (P/E <= 0)");
    } else {
      parts.push(clamp((20 - f.pe) / 20));
      reasons.push(`P/E ${f.pe}`);
    }
  }
  if (f.pb != null) {
    if (f.pb <= 0) {
      parts.push(-1);
      reasons.push("negativt eget kapital (P/B <= 0)");
    } else {
      parts.push(clamp((2 - f.pb) / 2));
      reasons.push(`P/B ${f.pb}`);
    }
  }
  const value = mean(parts);
  return value == null ? null : { value, reasons };
}

function momentum(f: StockFigures): Signal {
  const parts: number[] = [];
  const reasons: string[] = [];
  for (const [label, v] of [
    ["3m", f.change3m],
    ["6m", f.change6m],
    ["1y", f.change1y],
  ] as const) {
    if (v == null) continue;
    parts.push(clamp(v / 0.3));
    reasons.push(`${label} ${pct(v)}`);
  }
  if (f.sma200Distance != null) {
    parts.push(clamp(f.sma200Distance / 0.2));
    reasons.push(`${pct(f.sma200Distance)} mot 200-dagarssnitt`);
  }
  const value = mean(parts);
  return value == null ? null : { value, reasons };
}

function quality(f: StockFigures): Signal {
  if (f.dividendYield == null) return null;
  return { value: clamp((f.dividendYield - 0.02) / 0.04), reasons: [`yield ${pct(f.dividendYield)}`] };
}

export function score(f: StockFigures, cfg: ScoreConfig = defaultConfig): ScoreResult {
  const signals = [
    [cfg.weights.valuation, valuation(f)],
    [cfg.weights.momentum, momentum(f)],
    [cfg.weights.quality, quality(f)],
  ] as const;
  const totalWeight = signals.reduce((a, [w]) => a + w, 0);
  let weighted = 0;
  let available = 0;
  const reasons: string[] = [];
  for (const [w, s] of signals) {
    if (!s) continue;
    weighted += w * s.value;
    available += w;
    reasons.push(...s.reasons);
  }
  if (available === 0) return { score: 0, label: "hold", confidence: 0, reasons: [] };
  const s = weighted / totalWeight; // dividing by all weights shrinks thin-data scores toward 0
  const label: Label = s >= cfg.buyAt ? "buy" : s <= cfg.sellAt ? "sell" : "hold";
  return { score: s, label, reasons, confidence: available / totalWeight };
}
