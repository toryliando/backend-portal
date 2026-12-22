import { assertOk } from "./http";
import { ProviderError } from "./types";

const UA = "Mozilla/5.0 (compatible; PortalInvestidorBot/0.1)";

export interface Candle {
  t: number; // epoch em segundos
  c: number; // fechamento
  h: number | null;
  l: number | null;
  v: number | null; // volume em unidades
}

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

export function parseYahooHistory(text: string): Candle[] {
  let j: any;
  try {
    j = JSON.parse(text);
  } catch {
    throw new ProviderError("yahoo", "parse", "yahoo histórico: resposta não é JSON");
  }
  const r = j?.chart?.result?.[0];
  if (!r) throw new ProviderError("yahoo", "not_found", "yahoo histórico: sem resultado");
  const ts: unknown = r.timestamp;
  const q = r.indicators?.quote?.[0];
  if (!Array.isArray(ts) || !q)
    throw new ProviderError("yahoo", "parse", "yahoo histórico: sem série");
  const close: unknown[] = q.close ?? [];
  const high: unknown[] = q.high ?? [];
  const low: unknown[] = q.low ?? [];
  const vol: unknown[] = q.volume ?? [];
  const out: Candle[] = [];
  ts.forEach((t, i) => {
    const c = close[i];
    if (!isNum(t) || !isNum(c) || c <= 0) return;
    const h = high[i];
    const l = low[i];
    const v = vol[i];
    out.push({ t, c, h: isNum(h) ? h : null, l: isNum(l) ? l : null, v: isNum(v) ? v : null });
  });
  if (!out.length) throw new ProviderError("yahoo", "parse", "yahoo histórico: série vazia");
  return out;
}

export async function fetchYahooHistory(
  symbol: string,
  range: string,
  interval: string,
): Promise<Candle[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&includePrePost=false`;
  let res: Response;
  try {
    res = await fetch(url, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new ProviderError("yahoo", "network", "yahoo histórico: falha de rede");
  }
  assertOk("yahoo", res.status);
  return parseYahooHistory(await res.text());
}
