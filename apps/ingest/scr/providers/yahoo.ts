import { assertOk, httpGet, parseJson } from "./http";
import { ProviderError, type ProviderQuote, type QuoteProvider } from "./types";

const UA = "Mozilla/5.0 (compatible; PortalInvestidorBot/0.1)";

export function downsample(xs: number[], n: number): number[] {
  if (xs.length <= n) return xs;
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push(xs[Math.round((i * (xs.length - 1)) / (n - 1))]!);
  return out;
}

export function parseYahooChart(text: string): ProviderQuote {
  const j = parseJson<any>("yahoo", text);
  const r = j?.chart?.result?.[0];
  if (!r) throw new ProviderError("yahoo", "not_found", "yahoo sem resultado");
  const price = r.meta?.regularMarketPrice;
  if (typeof price !== "number")
    throw new ProviderError("yahoo", "parse", "yahoo sem regularMarketPrice");

  const ts: number[] = r.timestamp ?? [];
  const raw: (number | null)[] = r.indicators?.quote?.[0]?.close ?? [];
  const off: number = r.meta?.gmtoffset ?? 0;
  const pts: { t: number; c: number }[] = [];
  ts.forEach((t, i) => {
    const c = raw[i];
    if (typeof c === "number") pts.push({ t, c });
  });
  if (!pts.length) throw new ProviderError("yahoo", "parse", "yahoo sem pontos");

  // Variação do dia = preço atual vs último fechamento de um dia anterior
  // (chartPreviousClose em range=5d é o fechamento ANTES da janela: não serve).
  const dayOf = (t: number) => new Date((t + off) * 1000).toISOString().slice(0, 10);
  const last = pts[pts.length - 1]!;
  const lastDay = dayOf(last.t);
  let prev: number | undefined;
  for (let i = pts.length - 1; i >= 0; i--) {
    if (dayOf(pts[i]!.t) !== lastDay) {
      prev = pts[i]!.c;
      break;
    }
  }
  if (!prev) throw new ProviderError("yahoo", "parse", "yahoo sem fechamento anterior");

  return {
    price,
    change: (price / prev - 1) * 100,
    spark: downsample(
      pts.map((p) => p.c),
      20,
    ),
    asOf: last.t * 1000,
  };
}

export function createYahoo(): QuoteProvider {
  return {
    id: "yahoo",
    minIntervalMs: 250,
    async fetchQuote(symbol) {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=5d&interval=15m&includePrePost=false`;
      const { status, text } = await httpGet("yahoo", url, {
        headers: { "User-Agent": UA, Accept: "application/json" },
      });
      assertOk("yahoo", status, [429, 401, 403]); // 401/403 = bloqueio de IP
      return parseYahooChart(text);
    },
  };
}
