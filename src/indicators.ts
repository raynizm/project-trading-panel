// Exponential moving average, seeded with the first value.
export function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const out: number[] = [];
  for (const v of values) out.push(out.length ? v * k + out[out.length - 1]! * (1 - k) : v);
  return out;
}

// Wilder RSI. Returns the latest value, or null with fewer than period+1 closes.
export function rsi(closes: number[], period = 14): number | null {
  if (closes.length <= period) return null;
  let gain = 0,
    loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i]! - closes[i - 1]!;
    if (d >= 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i]! - closes[i - 1]!;
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
  }
  return loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
}

// MACD 12/26/9. Returns latest line, signal, histogram and the previous histogram (for cross detection), or null with under 35 closes.
export function macd(closes: number[]) {
  if (closes.length < 35) return null;
  const e12 = ema(closes, 12),
    e26 = ema(closes, 26);
  const line = closes.map((_, i) => e12[i]! - e26[i]!);
  const sig = ema(line, 9);
  const n = closes.length - 1;
  return { line: line[n]!, signal: sig[n]!, hist: line[n]! - sig[n]!, prevHist: line[n - 1]! - sig[n - 1]! };
}
