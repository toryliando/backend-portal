import { UNIVERSE, historyKey } from "@portal/contracts";
import { BUDGET_RULES, periodKey } from "../domain/budget";
import { buildAssetHistory, type Charts } from "../domain/history";
import { ProviderError } from "../providers/types";
import { fetchYahooHistory, type Candle } from "../providers/yahoo-history";
import type { PriceStatsRow, SnapshotRow, Store } from "../store/types";

// 1 ano diário gera 1M, 6M, 1A e as 52 semanas; 5A semanal; MÁX mensal
const PLAN = [
  { id: "daily", range: "1y", interval: "1d" },
  { id: "weekly", range: "5y", interval: "1wk" },
  { id: "monthly", range: "max", interval: "1mo" },
] as const;

// Job diário: o prazo cobre sexta à noite até a segunda à noite
export const HISTORY_FRESH_MS = 80 * 3_600_000;

export interface HistoryJobDeps {
  store: Store;
  fetchChart?: (symbol: string, range: string, interval: string) => Promise<Candle[]>;
  sleep?: (ms: number) => Promise<void>;
  delayMs?: number;
}

export interface HistoryJobResult {
  status: "ok" | "partial" | "failed";
  selected: number;
  ok: number;
  snapshots: number;
  failures: { symbol: string; reason: string }[];
  durationMs: number;
}

const kindOf = (e: unknown): string =>
  e instanceof ProviderError ? ((e as { kind?: string }).kind ?? "http") : "http";

export async function runHistoryJob(
  deps: HistoryJobDeps,
  opts: { now: Date; symbols?: string[] },
): Promise<HistoryJobResult> {
  const started = Date.now();
  const nowMs = opts.now.getTime();
  const fetchChart = deps.fetchChart ?? fetchYahooHistory;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const delay = deps.delayMs ?? 300;
  const want = opts.symbols?.length ? new Set(opts.symbols.map((s) => s.toUpperCase())) : null;
  const assets = UNIVERSE.filter((a) => !want || want.has(a.symbol));

  const rule = BUDGET_RULES.yahoo;
  const period = periodKey(rule, opts.now);
  const used = (await deps.store.getApiUsage([period])).get(`yahoo|${period}`) ?? 0;
  const cap = Math.floor(rule.limit * 0.8);
  let calls = 0;

  const snaps: SnapshotRow[] = [];
  const stats: PriceStatsRow[] = [];
  const failures: HistoryJobResult["failures"] = [];
  let complete = 0;
  let infra = 0;
  let aborted = false;

  for (const a of assets) {
    if (aborted) {
      failures.push({ symbol: a.symbol, reason: "abortado" });
      continue;
    }
    const charts: Charts = {};
    let reason: string | null = null;
    for (const step of PLAN) {
      if (used + calls >= cap) {
        reason = "orcamento";
        break;
      }
      calls++;
      await sleep(delay);
      try {
        charts[step.id] = await fetchChart(a.yahoo, step.range, step.interval);
        infra = 0;
      } catch (e) {
        const kind = kindOf(e);
        reason = kind;
        if (kind === "rate_limited" || kind === "auth" || kind === "network") {
          infra++;
          if (infra >= 3) aborted = true; // 3 falhas de infraestrutura seguidas: para tudo
        }
        if (step.id === "daily" || aborted) break; // sem o diário não há 1M, 6M, 1A nem 52 semanas
      }
    }

    const { responses, stats: st } = buildAssetHistory(a.symbol, charts);
    for (const r of responses) {
      snaps.push({
        key: historyKey(r.symbol, r.range),
        json: JSON.stringify(r),
        freshUntil: nowMs + HISTORY_FRESH_MS,
        updatedAt: nowMs,
      });
    }
    if (st) stats.push({ symbol: a.symbol, ...st, updatedAt: nowMs });
    if (responses.length === 5) complete++;
    else failures.push({ symbol: a.symbol, reason: reason ?? "incompleto" });
  }

  if (snaps.length) await deps.store.putSnapshots(snaps);
  if (stats.length) await deps.store.upsertPriceStats(stats);
  if (calls > 0) await deps.store.addApiUsage([{ provider: "yahoo", period, count: calls }], nowMs);

  const status = complete === assets.length ? "ok" : snaps.length === 0 ? "failed" : "partial";
  await deps.store.recordJobRun({
    job: "history",
    startedAt: started,
    finishedAt: Date.now(),
    status,
    details: JSON.stringify({ complete, snapshots: snaps.length, failures: failures.slice(0, 30) }),
  });
  return {
    status,
    selected: assets.length,
    ok: complete,
    snapshots: snaps.length,
    failures,
    durationMs: Date.now() - started,
  };
}
