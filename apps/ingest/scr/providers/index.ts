import { createBcb } from "./bcb";
import { createBrapi } from "../providers/brapi";
import { createCoinGecko } from "./coingecko";
import { createFinnhub } from "./finnhub";
import { createHgBrasil } from "./hgbrasil";
import type { ProviderId, QuoteProvider } from "./types";
import { createYahoo } from "./yahoo";

export function createProviders(
  env: Record<string, string | undefined> = process.env,
): Partial<Record<ProviderId, QuoteProvider>> {
  return {
    yahoo: createYahoo(),
    bcb: createBcb(),
    coingecko: createCoinGecko(env.COINGECKO_API_KEY),
    ...(env.BRAPI_TOKEN ? { brapi: createBrapi(env.BRAPI_TOKEN) } : {}),
    ...(env.HGBRASIL_KEY ? { hgbrasil: createHgBrasil(env.HGBRASIL_KEY) } : {}),
    ...(env.FINNHUB_API_KEY ? { finnhub: createFinnhub(env.FINNHUB_API_KEY) } : {}),
  };
}
