import { assertOk, httpGet, isNum, parseJson } from "./http";
import { ProviderError, type ProviderQuote, type QuoteProvider } from "./types";

export function parseBcb(text: string): ProviderQuote {
  const arr = parseJson<any[]>("bcb", text);
  if (!Array.isArray(arr) || arr.length === 0)
    throw new ProviderError("bcb", "not_found", "bcb sem dados");
  const last = arr[arr.length - 1];
  const prev = arr.length > 1 ? arr[arr.length - 2] : undefined;
  const price = Number(last?.valor);
  if (!isNum(price)) throw new ProviderError("bcb", "parse", "bcb valor inválido");
  const p = prev ? Number(prev.valor) : NaN;
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(last?.data ?? ""));
  return {
    price,
    change: isNum(p) && p !== 0 ? (price / p - 1) * 100 : 0,
    asOf: m ? Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) : Date.now(),
  };
}

export function createBcb(): QuoteProvider {
  return {
    id: "bcb",
    minIntervalMs: 0,
    async fetchQuote(series) {
      const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${series}/dados/ultimos/2?formato=json`;
      const { status, text } = await httpGet("bcb", url, {
        headers: { "User-Agent": "PortalInvestidorBot/0.1" },
      });
      assertOk("bcb", status);
      return parseBcb(text);
    },
  };
}
