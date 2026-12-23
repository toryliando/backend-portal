export type GroupId = "b3" | "us" | "fx" | "crypto" | "rate";
export type ProviderId =
  "yahoo" | "brapi" | "hgbrasil" | "coingecko" | "bcb" | "finnhub" | "fundamentus" | "fmp";

export interface Target {
  symbol: string;
  name: string;
  currency?: string;
  group: GroupId;
  ids: Partial<Record<ProviderId, string>>;
  chain: ProviderId[];
  refreshMinutes?: number; // cadência mínima (ex.: índices que só a brapi entrega)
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
