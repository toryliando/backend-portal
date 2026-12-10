import { redact } from "../lib/redact";
import type { ApiUsageIncrement, JobRun, QuoteRow, Store } from "./types";

export interface D1Config {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

const MAX_PARAMS = 100; // limite de parâmetros por query no D1
const QUOTE_COLS = 8;

export class D1HttpStore implements Store {
  constructor(
    private cfg: D1Config,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  private async query<T = Record<string, unknown>>(
    sql: string,
    params: unknown[] = [],
  ): Promise<T[]> {
    const url = `https://api.cloudflare.com/client/v4/accounts/${this.cfg.accountId}/d1/database/${this.cfg.databaseId}/query`;
    const res = await this.fetchImpl(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${this.cfg.apiToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ sql, params }),
      signal: AbortSignal.timeout(30000),
    });
    const text = await res.text();
    let json: any;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error(`D1 HTTP ${res.status}: resposta inválida`);
    }
    if (!res.ok || !json.success) {
      throw new Error(
        redact(`D1 erro ${res.status}: ${JSON.stringify(json.errors ?? text).slice(0, 300)}`),
      );
    }
    return (json.result?.[0]?.results ?? []) as T[];
  }

  async getQuoteTimestamps() {
    const rows = await this.query<{ symbol: string; updated_at: number }>(
      "SELECT symbol, updated_at FROM quotes",
    );
    return new Map(rows.map((r) => [r.symbol, Number(r.updated_at)]));
  }

  async getApiUsage(periods: string[]) {
    const out = new Map<string, number>();
    if (!periods.length) return out;
    const marks = periods.map(() => "?").join(",");
    const rows = await this.query<{ provider: string; period: string; count: number }>(
      `SELECT provider, period, count FROM api_usage WHERE period IN (${marks})`,
      periods,
    );
    for (const r of rows) out.set(`${r.provider}|${r.period}`, Number(r.count));
    return out;
  }

  async upsertQuotes(rows: QuoteRow[]) {
    const per = Math.floor(MAX_PARAMS / QUOTE_COLS);
    for (let i = 0; i < rows.length; i += per) {
      const chunk = rows.slice(i, i + per);
      const values = chunk.map(() => "(?,?,?,?,?,?,?,?)").join(",");
      const params = chunk.flatMap((r) => [
        r.symbol,
        r.name,
        r.price,
        r.change,
        r.currency,
        r.spark,
        r.source,
        r.updatedAt,
      ]);
      await this.query(
        `INSERT INTO quotes (symbol, name, price, "change", currency, spark, source, updated_at) VALUES ${values}
         ON CONFLICT(symbol) DO UPDATE SET name = excluded.name, price = excluded.price, "change" = excluded."change",
         currency = excluded.currency, spark = excluded.spark, source = excluded.source, updated_at = excluded.updated_at`,
        params,
      );
    }
  }

  async addApiUsage(incs: ApiUsageIncrement[], now: number) {
    for (const i of incs) {
      await this.query(
        `INSERT INTO api_usage (provider, period, count, updated_at) VALUES (?,?,?,?)
         ON CONFLICT(provider, period) DO UPDATE SET count = count + excluded.count, updated_at = excluded.updated_at`,
        [i.provider, i.period, i.count, now],
      );
    }
  }

  async recordJobRun(run: JobRun) {
    await this.query(
      "INSERT INTO job_runs (job, started_at, finished_at, status, details) VALUES (?,?,?,?,?)",
      [run.job, run.startedAt, run.finishedAt, run.status, run.details],
    );
  }
}
