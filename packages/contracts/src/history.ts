import { z } from "zod";

export const HISTORY_RANGES = ["1M", "6M", "1A", "5A", "MÁX"] as const;
export type HistoryRange = (typeof HISTORY_RANGES)[number];

const PARAM_TO_RANGE: Record<string, HistoryRange> = {
  "1m": "1M",
  "6m": "6M",
  "1a": "1A",
  "5a": "5A",
  max: "MÁX",
};

// "MÁX" -> "max": chave e URL ficam em ASCII
export const rangeToParam = (r: HistoryRange): string => (r === "MÁX" ? "max" : r.toLowerCase());
export const parseRangeParam = (s: string): HistoryRange | null =>
  PARAM_TO_RANGE[s.toLowerCase()] ?? null;
export const historyKey = (symbol: string, range: HistoryRange) =>
  `history:${symbol.toUpperCase()}:${rangeToParam(range)}`;

export interface HistoryResponse {
  symbol: string;
  range: HistoryRange;
  interval: "1d" | "1wk" | "1mo";
  t: number[]; // epoch em segundos
  series: number[]; // fechamentos (mesma ordem de t)
}

export const historySchema = z.object({
  symbol: z.string().min(1),
  range: z.enum(HISTORY_RANGES),
  interval: z.enum(["1d", "1wk", "1mo"]),
  t: z.array(z.number().int()),
  series: z.array(z.number().finite()),
}) satisfies z.ZodType<HistoryResponse>;
