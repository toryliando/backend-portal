import { assertOk, httpGet, isNum, parseJson } from "./http";
import { ProviderError, type ProviderQuote, type QuoteProvider } from "./types";

export function parseCoinGecko(text: string, id: string): ProviderQuote {
  const j = parseJson<any>("coingecko", text);
  const usd = j?.[id]?.usd;
  const change = j?.[id]?.usd_24h_change;
  if (!j?.[id]) throw new ProviderError("coingecko", "not_found", "coingecko sem moeda");
  if (!isNum(usd) || !isNum(change))
    throw new ProviderError("coingecko", "parse", "coingecko sem preço/variação");
  return { price: usd, change, asOf: Date.now() };
}

export function createCoinGecko(apiKey?: string): QuoteProvider {
  return {
    id: "coingecko",
    minIntervalMs: 700,
    async fetchQuote(id) {
      const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(id)}&vs_currencies=usd&include_24hr_change=true`;
      const headers: Record<string, string> = { "User-Agent": "PortalInvestidorBot/0.1" };
      if (apiKey) headers["x-cg-demo-api-key"] = apiKey;
      const { status, text } = await httpGet("coingecko", url, { headers });
      assertOk("coingecko", status);
      return parseCoinGecko(text, id);
    },
  };
}
