import { useEffect, useState } from "react";
import type { Position } from "../account";
import type { Candle, StockInfo } from "../avanza";
import type { Row } from "../server";

export type Data = { rows: Row[]; lastScanned: string | null };
export type Portfolio = { cash: number; total: number; startCash: number; positions: Position[] };

export async function api<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(
    url,
    body === undefined ? undefined : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`);
  return data;
}

export const getChart = (id: string, range: string) => api<Candle[]>(`/api/chart/${encodeURIComponent(id)}?range=${range}`);

// Chart markers and the info panels share one request per stock
const infoCache = new Map<string, Promise<StockInfo>>();
export function getInfo(id: string): Promise<StockInfo> {
  let p = infoCache.get(id);
  if (!p) {
    p = api<StockInfo>(`/api/info/${encodeURIComponent(id)}`);
    p.catch(() => infoCache.delete(id));
    infoCache.set(id, p);
  }
  return p;
}

export type Loaded<T> = { loading: true; data?: undefined; error?: undefined } | { loading: false; data?: T; error?: Error };

/** Runs `load` whenever `key` changes; results for a stale key are dropped. */
export function useLoad<T>(key: string, load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<{ key: string; data?: T; error?: Error } | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` identifies the request; `load` is a fresh closure every render
  useEffect(() => {
    let live = true;
    load().then(
      (data) => live && setState({ key, data }),
      (error: Error) => live && setState({ key, error }),
    );
    return () => {
      live = false;
    };
  }, [key]);
  return state?.key === key ? { loading: false, data: state.data, error: state.error } : { loading: true };
}
