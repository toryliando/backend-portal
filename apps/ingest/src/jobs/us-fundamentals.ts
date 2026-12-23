import { BUDGET_RULES, periodKey } from "../domain/budget";
import { mapUsStock, usFundamentalSymbols } from "../domain/us-fundamentals";
import { fmpGet as defaultFmpGet } from "../providers/fmp";
import { ProviderError } from "../providers/types";
import type { FundamentalsRow, Store } from "../store/types";

const CALLS_PER_SYMBOL = 3; // profile + ratios-ttm + key-metrics-ttm

export interface UsFundamentalsJobDeps {
  store: Store;
  apiKey?: string;
  fmpGet?: (path: string, apiKey: string) => Promise<Record<string, unknown>>;
  sleep?: (ms: number) => Promise<void>;
  delayMs?: number;
}

export interface UsFundamentalsJobResult {
  status: "ok" | "partial" | "failed" | "skipped";
  fetched: number;
  failures: { symbol: string; reason: string }[];
  durationMs: number;
  error?: string;
}

const kindOf = (e: unknown): string =>
  e instanceof ProviderError ? ((e as { kind?: string }).kind ?? "http") : "http";

export async function runStockFundamentalsJob(
  deps: UsFundamentalsJobDeps,
  opts: { now: Date },
): Promise<UsFundamentalsJobResult> {
  const started = Date.now();
  const nowMs = opts.now.getTime();
  const key = deps.apiKey !== undefined ? deps.apiKey : (process.env.FMP_API_KEY ?? "");
  if (!key)
    return { status: "skipped", fetched: 0, failures: [], durationMs: 0, error: "sem FMP_API_KEY" };

  const fmp = deps.fmpGet ?? defaultFmpGet;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const delay = deps.delayMs ?? 1200; // ritmo lento: o FMP grátis limita rajadas

  const rule = BUDGET_RULES.fmp;
  const period = periodKey(rule, opts.now);
  const used = (await deps.store.getApiUsage([period])).get(`fmp|${period}`) ?? 0;
  const cap = Math.floor(rule.limit * 0.8);
  let calls = 0;

  // 1 chamada; se o FMP responder "rate_limited", espera e tenta mais uma vez
  async function get(path: string): Promise<Record<string, unknown>> {
    calls++;
    await sleep(delay);
    try {
      return await fmp(path, key);
    } catch (e) {
      if (kindOf(e) !== "rate_limited") throw e;
      await sleep(8000);
      calls++;
      return await fmp(path, key);
    }
  }

  const rows: FundamentalsRow[] = [];
  const failures: UsFundamentalsJobResult["failures"] = [];

  for (const symbol of usFundamentalSymbols()) {
    if (used + calls + CALLS_PER_SYMBOL > cap) {
      failures.push({ symbol, reason: "orcamento" });
      continue;
    }
    try {
      const q = encodeURIComponent(symbol);
      const profile = await get(`profile?symbol=${q}`);
      const ratios = await get(`ratios-ttm?symbol=${q}`);
      const metrics = await get(`key-metrics-ttm?symbol=${q}`);
      const v = mapUsStock(profile, ratios, metrics);
      if (!v) {
        failures.push({ symbol, reason: "invalido" });
        continue;
      }
      rows.push({
        symbol,
        dy: v.dy,
        pl: v.pl,
        pvp: v.pvp,
        margin: v.margin,
        roe: v.roe,
        marketCap: v.marketCap,
        volume: v.volume,
        vacancy: v.vacancy,
        low52: null,
        high52: null,
        indicators: JSON.stringify(v.extra),
        source: "fmp",
        updatedAt: nowMs,
      });
    } catch (e) {
      failures.push({ symbol, reason: kindOf(e) });
    }
  }

  if (rows.length) await deps.store.upsertFundamentals(rows);
  if (calls > 0) await deps.store.addApiUsage([{ provider: "fmp", period, count: calls }], nowMs);

  const status = rows.length === 0 ? "failed" : failures.length ? "partial" : "ok";
  await deps.store.recordJobRun({
    job: "us-fundamentals",
    startedAt: started,
    finishedAt: Date.now(),
    status,
    details: JSON.stringify({ fetched: rows.length, failures: failures.slice(0, 30) }),
  });
  return { status, fetched: rows.length, failures, durationMs: Date.now() - started };
}
