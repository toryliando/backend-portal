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
  getApiUsage(periods: string[]): Promise<Map<string, number>>; // chave "provider|period"
  upsertQuotes(rows: QuoteRow[]): Promise<void>;
  addApiUsage(increments: ApiUsageIncrement[], now: number): Promise<void>;
  recordJobRun(run: JobRun): Promise<void>;
}
