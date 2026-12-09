import { assertOk, httpGet, isNum, parseJson } from "./http";
import { ProviderError, type ProviderQuote, type QuoteProvider } from "./types";

export function parseBrapi(text: string): ProviderQuote {
  const j = parseJson<any>("brapi", text);
  const r = j?.results?.[0];
  if (!r) throw new ProviderError("brapi", "not_found", "brapi sem resultado");
  if (!isNum(r.regularMarketPrice) || !isNum(r.regularMarketChangePercent)) {
    throw new ProviderError("brapi", "parse", "brapi sem preço/variação");
  }
  const t = r.regularMarketTime ? Date.parse(r.regularMarketTime) : NaN;
  return {
    price: r.regularMarketPrice,
    change: r.regularMarketChangePercent,
    asOf: Number.isFinite(t) ? t : Date.now(),
  };
}

// Plano grátis: 1 ticker por chamada. Sem spark (fallback).
export function createBrapi(token: string): QuoteProvider {
  return {
    id: "brapi",
    minIntervalMs: 200,
    async fetchQuote(symbol) {
      const url = `https://brapi.dev/api/quote/${encodeURIComponent(symbol)}?token=${token}`;
      const { status, text } = await httpGet("brapi", url);
      assertOk("brapi", status, [429, 402]); // 402 = limite do plano excedido
      return parseBrapi(text);
    },
  };
}
