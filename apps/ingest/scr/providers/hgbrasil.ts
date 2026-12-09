import { assertOk, httpGet, isNum, parseJson } from "./http";
import { ProviderError, type ProviderQuote, type QuoteProvider } from "./types";

// ATENÇÃO: formato inferido da documentação (results[].quote.value / change_percent).
// Substitua a fixture do teste por uma resposta real (veja spike-output/providers.json).
export function parseHgBrasil(text: string): ProviderQuote {
  const j = parseJson<any>("hgbrasil", text);
  const r = j?.results?.[0];
  if (!r) throw new ProviderError("hgbrasil", "not_found", "hgbrasil sem resultado");
  const price = r.quote?.value;
  const change = r.quote?.change_percent;
  if (!isNum(price) || !isNum(change))
    throw new ProviderError("hgbrasil", "parse", "hgbrasil sem preço/variação");
  return { price, change, asOf: Date.now() };
}

export function createHgBrasil(key: string): QuoteProvider {
  return {
    id: "hgbrasil",
    minIntervalMs: 600,
    async fetchQuote(symbol) {
      const url = `https://api.hgbrasil.com/v2/finance/quotes?tickers=${encodeURIComponent(symbol)}&key=${key}`;
      const { status, text } = await httpGet("hgbrasil", url);
      assertOk("hgbrasil", status);
      return parseHgBrasil(text);
    },
  };
}
