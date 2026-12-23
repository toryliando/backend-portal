import { assertOk } from "./http";
import { ProviderError } from "./types";

const UA = "Mozilla/5.0 (compatible; PortalInvestidorBot/0.1)";

// Devolve o primeiro item da resposta. A chave nunca entra em mensagem de erro.
export async function fmpGet(path: string, apiKey: string): Promise<Record<string, unknown>> {
  const sep = path.includes("?") ? "&" : "?";
  let res: Response;
  try {
    res = await fetch(`https://financialmodelingprep.com/stable/${path}${sep}apikey=${apiKey}`, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    throw new ProviderError("fmp", "network", "fmp: falha de rede");
  }
  assertOk("fmp", res.status);
  let j: unknown;
  try {
    j = await res.json();
  } catch {
    throw new ProviderError("fmp", "parse", "fmp: resposta não é JSON");
  }
  const item = Array.isArray(j) ? j[0] : j;
  if (!item || typeof item !== "object")
    throw new ProviderError("fmp", "not_found", "fmp: sem dados");
  return item as Record<string, unknown>;
}
