import type {
  ApiUsageIncrement,
  FundamentalsRow,
  JobRun,
  PriceStatsRow,
  QuoteRow,
  SnapshotRow,
  Store,
} from "./types";

export interface MemoryState {
  quotes: QuoteRow[];
  fundamentals: FundamentalsRow[];
  priceStats: PriceStatsRow[];
  usage: [string, number][];
  snapshots: SnapshotRow[];
}

export class MemoryStore implements Store {
  quotes = new Map<string, QuoteRow>();
  fundamentals = new Map<string, FundamentalsRow>();
  priceStats = new Map<string, PriceStatsRow>();
  usage = new Map<string, number>();
  snapshots = new Map<string, SnapshotRow>();
  runs: JobRun[] = [];

  async getQuoteTimestamps() {
    return new Map([...this.quotes].map(([k, v]) => [k, v.updatedAt]));
  }
  async getQuotes() {
    return [...this.quotes.values()];
  }
  async getFundamentals() {
    return [...this.fundamentals.values()];
  }
  async getPriceStats() {
    return [...this.priceStats.values()];
  }
  async getApiUsage(periods: string[]) {
    const out = new Map<string, number>();
    for (const [k, v] of this.usage) if (periods.includes(k.split("|")[1] ?? "")) out.set(k, v);
    return out;
  }
  async upsertQuotes(rows: QuoteRow[]) {
    for (const r of rows) this.quotes.set(r.symbol, r);
  }
  async upsertFundamentals(rows: FundamentalsRow[]) {
    for (const r of rows) {
      const prev = this.fundamentals.get(r.symbol);
      this.fundamentals.set(r.symbol, {
        ...r,
        low52: r.low52 ?? prev?.low52 ?? null,
        high52: r.high52 ?? prev?.high52 ?? null,
      });
    }
  }
  async upsertPriceStats(rows: PriceStatsRow[]) {
    for (const r of rows) this.priceStats.set(r.symbol, r);
  }
  async addApiUsage(incs: ApiUsageIncrement[]) {
    for (const i of incs) {
      const k = `${i.provider}|${i.period}`;
      this.usage.set(k, (this.usage.get(k) ?? 0) + i.count);
    }
  }
  async putSnapshots(rows: SnapshotRow[]) {
    for (const r of rows) this.snapshots.set(r.key, r);
  }
  async recordJobRun(run: JobRun) {
    this.runs.push(run);
  }

  // Só para o modo dry local: guarda e recarrega o estado entre rodadas
  dump(): MemoryState {
    return {
      quotes: [...this.quotes.values()],
      fundamentals: [...this.fundamentals.values()],
      priceStats: [...this.priceStats.values()],
      usage: [...this.usage],
      snapshots: [...this.snapshots.values()],
    };
  }
  load(s: Partial<MemoryState>) {
    for (const r of s.quotes ?? []) this.quotes.set(r.symbol, r);
    for (const r of s.fundamentals ?? []) this.fundamentals.set(r.symbol, r);
    for (const r of s.priceStats ?? []) this.priceStats.set(r.symbol, r);
    for (const [k, v] of s.usage ?? []) this.usage.set(k, v);
    for (const r of s.snapshots ?? []) this.snapshots.set(r.key, r);
  }
}
