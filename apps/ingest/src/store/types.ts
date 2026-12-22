export interface QuoteRow {
  symbol: string;
  name: string;
  price: number;
  change: number;
  currency: string | null;
  spark: string | null; // JSON number[]
  source: string;
  updatedAt: number;
}

export interface FundamentalsRow {
  symbol: string;
  dy: number | null;
  pl: number | null;
  pvp: number | null;
  margin: number | null;
  roe: number | null;
  marketCap: number | null; // bilhões
  volume: number | null; // milhões
  vacancy: number | null;
  low52: number | null;
  high52: number | null;
  indicators: string; // JSON com os valores extras (lpa, vpa, ...)
  source: string;
  updatedAt: number;
}

export interface SnapshotRow {
  key: string;
  json: string;
  freshUntil: number;
  updatedAt: number;
}

export interface ApiUsageIncrement {
  provider: string;
  period: string;
  count: number;
}

export interface JobRun {
  job: string;
  startedAt: number;
  finishedAt: number;
  status: "ok" | "partial" | "failed";
  details: string;
}

export interface Store {
  getQuoteTimestamps(): Promise<Map<string, number>>;
  getQuotes(): Promise<QuoteRow[]>;
  getFundamentals(): Promise<FundamentalsRow[]>;
  getApiUsage(periods: string[]): Promise<Map<string, number>>; // chave "provider|period"
  upsertQuotes(rows: QuoteRow[]): Promise<void>;
  upsertFundamentals(rows: FundamentalsRow[]): Promise<void>;
  addApiUsage(increments: ApiUsageIncrement[], now: number): Promise<void>;
  putSnapshots(rows: SnapshotRow[]): Promise<void>;
  recordJobRun(run: JobRun): Promise<void>;
  getPriceStats(): Promise<PriceStatsRow[]>;
  upsertPriceStats(rows: PriceStatsRow[]): Promise<void>;
}

export interface PriceStatsRow {
  symbol: string;
  low52: number | null;
  high52: number | null;
  volume: number | null; // milhões
  updatedAt: number;
}
