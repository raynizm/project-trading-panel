export type Pt = { t: number; open: number | null; high: number | null; low: number | null; close: number };
export type Bar = { t: number; open: number; high: number; low: number; close: number };

const full = (p: Pt): Bar => {
  const open = p.open ?? p.close;
  return { t: p.t, open, high: p.high ?? Math.max(open, p.close), low: p.low ?? Math.min(open, p.close), close: p.close };
};

export function heikinAshi(pts: Pt[]): Bar[] {
  const out: Bar[] = [];
  for (const p of pts.map(full)) {
    const close = (p.open + p.high + p.low + p.close) / 4;
    const prev = out.at(-1);
    const open = prev ? (prev.open + prev.close) / 2 : (p.open + p.close) / 2;
    out.push({ t: p.t, open, close, high: Math.max(p.high, open, close), low: Math.min(p.low, open, close) });
  }
  return out;
}

// Renko on closes. shortcut: brick = 1/30 of the close range instead of ATR, swap for ATR if bricks look off.
export function renko(pts: Pt[]): Bar[] {
  if (pts.length < 2) return [];
  const cl = pts.map((p) => p.close);
  const brick = (Math.max(...cl) - Math.min(...cl)) / 30;
  if (!(brick > 0)) return [];
  const out: Bar[] = [];
  let up = 0, top = cl[0]!, bot = cl[0]!; // up: 1/-1 trend; top/bot: edges of the last brick
  const push = (t: number, open: number, close: number) =>
    out.push({ t, open, close, high: Math.max(open, close), low: Math.min(open, close) });
  for (const p of pts) {
    for (;;) {
      if (up >= 0 && p.close >= top + brick) { push(p.t, top, top + brick); bot = top; top += brick; up = 1; }
      else if (up <= 0 && p.close <= bot - brick) { push(p.t, bot, bot - brick); top = bot; bot -= brick; up = -1; }
      else if (up === 1 && p.close <= bot - brick) { push(p.t, bot, bot - brick); top = bot; bot -= brick; up = -1; } // reversal needs a full brick past the last brick's open
      else if (up === -1 && p.close >= top + brick) { push(p.t, top, top + brick); bot = top; top += brick; up = 1; }
      else break;
    }
  }
  return out;
}
