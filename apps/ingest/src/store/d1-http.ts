import { redact } from "../lib/redact";
import type {
  ApiUsageIncrement,
  FundamentalsRow,
  JobRun,
  QuoteRow,
  SnapshotRow,
  Store,
  PriceStatsRow,
} from "./types";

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

  async getQuotes(): Promise<QuoteRow[]> {
    const rows = await this.query<{
      symbol: string;
      name: string;
      price: number;
      change: number;
      currency: string | null;
      spark: string | null;
      source: string;
      updated_at: number;
    }>(`SELECT symbol, name, price, "change", currency, spark, source, updated_at FROM quotes`);
    return rows.map((r) => ({
      symbol: r.symbol,
      name: r.name,
      price: Number(r.price),
      change: Number(r.change),
      currency: r.currency,
      spark: r.spark,
      source: r.source,
      updatedAt: Number(r.updated_at),
    }));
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

  async putSnapshots(rows: SnapshotRow[]) {
    const per = 10;
    for (let i = 0; i < rows.length; i += per) {
      const chunk = rows.slice(i, i + per);
      const values = chunk.map(() => "(?,?,?,?)").join(",");
      await this.query(
        `INSERT INTO snapshots (key, json, fresh_until, updated_at) VALUES ${values}
         ON CONFLICT(key) DO UPDATE SET json = excluded.json, fresh_until = excluded.fresh_until, updated_at = excluded.updated_at`,
        chunk.flatMap((r) => [r.key, r.json, r.freshUntil, r.updatedAt]),
      );
    }
  }

  async getFundamentals(): Promise<FundamentalsRow[]> {
    const rows = await this.query<Record<string, unknown>>(
      `SELECT symbol, dy, pl, pvp, margin, roe, market_cap, volume, vacancy, low52, high52, indicators, source, updated_at FROM fundamentals`,
    );
    const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    return rows.map((r) => ({
      symbol: String(r.symbol),
      dy: num(r.dy),
      pl: num(r.pl),
      pvp: num(r.pvp),
      margin: num(r.margin),
      roe: num(r.roe),
      marketCap: num(r.market_cap),
      volume: num(r.volume),
      vacancy: num(r.vacancy),
      low52: num(r.low52),
      high52: num(r.high52),
      indicators: String(r.indicators ?? "{}"),
      source: String(r.source),
      updatedAt: Number(r.updated_at),
    }));
  }

  async upsertFundamentals(rows: FundamentalsRow[]) {
    const COLS = 14;
    const per = Math.floor(MAX_PARAMS / COLS); // 7 linhas por consulta
    const ph = `(${Array(COLS).fill("?").join(",")})`;
    for (let i = 0; i < rows.length; i += per) {
      const chunk = rows.slice(i, i + per);
      await this.query(
        `INSERT INTO fundamentals (symbol, dy, pl, pvp, margin, roe, market_cap, volume, vacancy, low52, high52, indicators, source, updated_at)
         VALUES ${chunk.map(() => ph).join(",")}
         ON CONFLICT(symbol) DO UPDATE SET dy = excluded.dy, pl = excluded.pl, pvp = excluded.pvp, margin = excluded.margin,
         roe = excluded.roe, market_cap = excluded.market_cap, volume = excluded.volume, vacancy = excluded.vacancy,
         indicators = excluded.indicators, source = excluded.source, updated_at = excluded.updated_at`,
        chunk.flatMap((r) => [
          r.symbol,
          r.dy,
          r.pl,
          r.pvp,
          r.margin,
          r.roe,
          r.marketCap,
          r.volume,
          r.vacancy,
          r.low52,
          r.high52,
          r.indicators,
          r.source,
          r.updatedAt,
        ]),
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

  async getPriceStats(): Promise<PriceStatsRow[]> {
    const rows = await this.query<Record<string, unknown>>(
      `SELECT symbol, low52, high52, volume, updated_at FROM price_stats`,
    );
    const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
    return rows.map((r) => ({
      symbol: String(r.symbol),
      low52: num(r.low52),
      high52: num(r.high52),
      volume: num(r.volume),
      updatedAt: Number(r.updated_at),
    }));
  }

  async upsertPriceStats(rows: PriceStatsRow[]) {
    const COLS = 5;
    const per = Math.floor(MAX_PARAMS / COLS);
    const ph = `(${Array(COLS).fill("?").join(",")})`;
    for (let i = 0; i < rows.length; i += per) {
      const chunk = rows.slice(i, i + per);
      await this.query(
        `INSERT INTO price_stats (symbol, low52, high52, volume, updated_at) VALUES ${chunk.map(() => ph).join(",")}
         ON CONFLICT(symbol) DO UPDATE SET low52 = excluded.low52, high52 = excluded.high52, volume = excluded.volume, updated_at = excluded.updated_at`,
        chunk.flatMap((r) => [r.symbol, r.low52, r.high52, r.volume, r.updatedAt]),
      );
    }
  }
}
