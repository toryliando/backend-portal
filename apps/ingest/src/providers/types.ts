export type ProviderId = "yahoo" | "brapi" | "hgbrasil" | "coingecko" | "bcb" | "finnhub";
export type GroupId = "b3" | "us" | "fx" | "crypto" | "rate";

export interface Target {
  symbol: string; // símbolo no portal (PETR4, IBOV, USD/BRL…)
  name: string;
  currency?: string;
  group: GroupId;
  ids: Partial<Record<ProviderId, string>>; // símbolo em cada provedor
  chain: ProviderId[]; // ordem de preferência
}

export interface ProviderQuote {
  price: number;
  change: number; // % no dia
  spark?: number[];
  asOf: number; // epoch ms do dado
}

export type ProviderErrorKind =
  "rate_limited" | "auth" | "not_found" | "http" | "parse" | "network";

export class ProviderError extends Error {
  constructor(
    public provider: ProviderId,
    public kind: ProviderErrorKind,
    message: string,
    public status?: number,
  ) {
    super(message);
    this.name = "ProviderError";
  }
}

export interface QuoteProvider {
  id: ProviderId;
  minIntervalMs: number; // espaçamento mínimo entre chamadas
  fetchQuote(providerSymbol: string, target: Target): Promise<ProviderQuote>;
}
