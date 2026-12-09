import { assertOk, httpGet, isNum, parseJson } from "./http";
import { ProviderError, type ProviderQuote, type QuoteProvider } from "./types";

export function parseFinnhub(text: string): ProviderQuote {
  const j = parseJson<any>("finnhub", text);
  if (!j || !isNum(j.c) || !isNum(j.dp))
    throw new ProviderError("finnhub", "parse", "finnhub sem preço/variação");
  if (j.c === 0) throw new ProviderError("finnhub", "not_found", "finnhub símbolo desconhecido");
  return { price: j.c, change: j.dp, asOf: isNum(j.t) && j.t > 0 ? j.t * 1000 : Date.now() };
}

export function createFinnhub(token: string): QuoteProvider {
  return {
    id: "finnhub",
    minIntervalMs: 1100,
    async fetchQuote(symbol) {
      const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${token}`;
      const { status, text } = await httpGet("finnhub", url);
      assertOk("finnhub", status);
      return parseFinnhub(text);
    },
  };
}
