import type { ApiUsageIncrement, JobRun, QuoteRow, Store } from "./types";

export class MemoryStore implements Store {
  quotes = new Map<string, QuoteRow>();
  usage = new Map<string, number>();
  runs: JobRun[] = [];

  async getQuoteTimestamps() {
    return new Map([...this.quotes].map(([k, v]) => [k, v.updatedAt]));
  }
  async getApiUsage(periods: string[]) {
    const out = new Map<string, number>();
    for (const [k, v] of this.usage) if (periods.includes(k.split("|")[1] ?? "")) out.set(k, v);
    return out;
  }
  async upsertQuotes(rows: QuoteRow[]) {
    for (const r of rows) this.quotes.set(r.symbol, r);
  }
  async addApiUsage(incs: ApiUsageIncrement[]) {
    for (const i of incs) {
      const k = `${i.provider}|${i.period}`;
      this.usage.set(k, (this.usage.get(k) ?? 0) + i.count);
    }
  }
  async recordJobRun(run: JobRun) {
    this.runs.push(run);
  }
}
