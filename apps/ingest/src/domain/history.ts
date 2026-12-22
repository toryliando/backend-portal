import { historySchema, type HistoryRange, type HistoryResponse } from "@portal/contracts";
import type { Candle } from "../providers/yahoo-history";

const DAY = 86_400;
export const MAX_POINTS = 260;
export const MIN_DAILY = 20; // abaixo disso o diário não serve para 52 semanas
const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

export interface PriceStats {
  low52: number | null;
  high52: number | null;
  volume: number | null; // milhões
}

export interface Charts {
  daily?: Candle[];
  weekly?: Candle[];
  monthly?: Candle[];
}

// Pontos dentro de N dias antes do último candle (não do relógio: determinístico)
export function sliceDays(candles: Candle[], days: number): Candle[] {
  const last = candles[candles.length - 1];
  if (!last) return [];
  const from = last.t - days * DAY;
  return candles.filter((c) => c.t >= from);
}

export function sampleEven<T>(xs: T[], n: number): T[] {
  if (xs.length <= n) return xs;
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(xs[Math.round((i * (xs.length - 1)) / (n - 1))]!);
  return out;
}

export function computeStats(daily: Candle[]): PriceStats {
  let low = Infinity;
  let high = -Infinity;
  for (const c of sliceDays(daily, 365)) {
    const lo = c.l != null && c.l > 0 ? c.l : c.c;
    const hi = c.h != null && c.h > 0 ? c.h : c.c;
    if (lo < low) low = lo;
    if (hi > high) high = hi;
  }
  const withVol = daily.slice(-30).filter((c) => c.v != null && c.v > 0);
  const volume =
    withVol.length >= 10
      ? withVol.reduce((s, c) => s + c.c * (c.v as number), 0) / withVol.length / 1e6
      : null;
  return {
    low52: Number.isFinite(low) ? r4(low) : null,
    high52: Number.isFinite(high) ? r4(high) : null,
    volume: volume != null ? Math.round(volume * 100) / 100 : null,
  };
}

export function toResponse(
  symbol: string,
  range: HistoryRange,
  interval: HistoryResponse["interval"],
  candles: Candle[],
): HistoryResponse | null {
  if (candles.length < 2) return null;
  const pts = sampleEven(candles, MAX_POINTS);
  const parsed = historySchema.safeParse({
    symbol,
    range,
    interval,
    t: pts.map((c) => c.t),
    series: pts.map((c) => r4(c.c)),
  });
  return parsed.success ? parsed.data : null;
}

export function buildAssetHistory(
  symbol: string,
  charts: Charts,
): { responses: HistoryResponse[]; stats: PriceStats | null } {
  const responses: HistoryResponse[] = [];
  let stats: PriceStats | null = null;
  const d = charts.daily;
  if (d && d.length >= MIN_DAILY) {
    for (const [range, days] of [
      ["1M", 30],
      ["6M", 183],
      ["1A", 366],
    ] as const) {
      const r = toResponse(symbol, range, "1d", sliceDays(d, days));
      if (r) responses.push(r);
    }
    stats = computeStats(d);
  }
  if (charts.weekly) {
    const r = toResponse(symbol, "5A", "1wk", charts.weekly);
    if (r) responses.push(r);
  }
  if (charts.monthly) {
    const r = toResponse(symbol, "MÁX", "1mo", charts.monthly);
    if (r) responses.push(r);
  }
  return { responses, stats };
}
