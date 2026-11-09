import { defaultConfig, type Label } from "../score";

// One Swedish number format (decimal comma) for every figure
export const sek = (n: number) => n.toLocaleString("sv-SE", { maximumFractionDigits: 2 });
export const nf = (n: number, d = 2) => n.toLocaleString("sv-SE", { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (c: number) => `${c > 0 ? "+" : ""}${nf(c * 100)}%`;
export const signed = (n: number) => (n > 0 ? "+" : "") + sek(n);

export type Tone = Label | "flat";
export const tone = (n: number): Tone => (n > 0 ? "buy" : n < 0 ? "sell" : "flat"); // a zero move is neither
export const scoreTone = (s: number): Label => (s >= defaultConfig.buyAt ? "buy" : s <= defaultConfig.sellAt ? "sell" : "hold");

export const LABELS = ["buy", "hold", "sell"] as const;
export const SV: Record<Label, string> = { buy: "Köp", hold: "Håll", sell: "Sälj" }; // display only; data keys stay English

// Literal class names so Tailwind sees them
export const TEXT: Record<Tone, string> = { buy: "text-buy", sell: "text-sell", hold: "text-hold", flat: "text-muted-foreground" };
export const BG: Record<Label, string> = { buy: "bg-buy", sell: "bg-sell", hold: "bg-hold" };
export const TINT: Record<Tone, string> = {
  buy: "bg-buy/15 text-buy",
  sell: "bg-sell/15 text-sell",
  hold: "bg-hold/15 text-hold",
  flat: "bg-muted text-muted-foreground",
};

export const stockHref = (id: string) => `#/stock/${encodeURIComponent(id)}`;
