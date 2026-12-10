import { quoteSchema, type Quote } from "@portal/contracts";
import { BudgetGuard } from "../domain/budget";
import { CircuitBreaker, RateGate, fetchWithFallback } from "../domain/chain";
import { isGroupOpen } from "../domain/market-hours";
import type { GroupId, ProviderId, ProviderQuote, QuoteProvider, Target } from "../providers/types";
import type { QuoteRow, Store } from "../store/types";

const RATE_MAX_AGE_MS = 6 * 3600 * 1000;
const MAX_ABS_CHANGE = 60; // variação diária acima disso é tratada como dado inválido
const CADENCE_TOLERANCE_MIN = 5;

export interface QuotesJobDeps {
  store: Store;
  providers: Partial<Record<ProviderId, QuoteProvider>>;
  targets: Target[];
  sleep?: (ms: number) => Promise<void>;
}

export interface QuotesJobOptions {
  now: Date;
  force?: boolean;
  groups?: GroupId[];
}

export interface QuotesJobResult {
  status: "ok" | "partial" | "failed" | "skipped";
  selected: number;
  fetched: number;
  failures: { symbol: string; reason: string; attempts: string[] }[];
  usedBySource: Record<string, number>;
  durationMs: number;
}

const round = (n: number, d: number) => Number(n.toFixed(d));
const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function buildQuote(t: Target, p: ProviderQuote): Quote | null {
  if (!(p.price > 0) || Math.abs(p.change) > MAX_ABS_CHANGE) return null;
  const q = {
    symbol: t.symbol,
    name: t.name,
    price: round(p.price, 4),
    change: round(p.change, 2),
    ...(t.currency ? { currency: t.currency } : {}),
    ...(p.spark?.length ? { spark: p.spark.map((x) => round(x, 4)) } : {}),
  };
  const r = quoteSchema.safeParse(q);
  return r.success ? r.data : null;
}

export async function runQuotesJob(
  deps: QuotesJobDeps,
  opts: QuotesJobOptions,
): Promise<QuotesJobResult> {
  const started = Date.now();
  const nowMs = opts.now.getTime();
  const sleep = deps.sleep ?? defaultSleep;
  const timestamps = await deps.store.getQuoteTimestamps();
  const groupFilter = opts.groups ? new Set(opts.groups) : undefined;

  const selected = deps.targets.filter((t) => {
    if (groupFilter && !groupFilter.has(t.group)) return false;
    if (opts.force) return true;
    const ts = timestamps.get(t.symbol);
    if (ts === undefined) return true; // partida a frio
    // cadência própria: ainda não é hora de buscar de novo
    if (t.refreshMinutes && nowMs - ts < (t.refreshMinutes - CADENCE_TOLERANCE_MIN) * 60000)
      return false;
    if (isGroupOpen(t.group, opts.now)) return true;
    return t.group === "rate" && nowMs - ts > RATE_MAX_AGE_MS;
  });

  if (!selected.length) {
    return {
      status: "skipped",
      selected: 0,
      fetched: 0,
      failures: [],
      usedBySource: {},
      durationMs: Date.now() - started,
    };
  }

  const usedProviders = [...new Set(selected.flatMap((t) => t.chain))];
  const initial = await deps.store.getApiUsage(BudgetGuard.periodsFor(usedProviders, opts.now));
  const budget = new BudgetGuard(opts.now, initial);
  const breaker = new CircuitBreaker(3);
  const gate = new RateGate(Date.now, sleep);

  const rows: QuoteRow[] = [];
  const failures: QuotesJobResult["failures"] = [];
  const usedBySource: Record<string, number> = {};

  for (const target of selected) {
    const out = await fetchWithFallback(target, {
      providers: deps.providers,
      budget,
      breaker,
      gate,
    });
    const attempts = out.attempts.map((a) => `${a.provider}:${a.outcome}`);
    if (!out.ok) {
      failures.push({ symbol: target.symbol, reason: "sem_fonte", attempts });
      continue;
    }
    const q = buildQuote(target, out.quote);
    if (!q) {
      failures.push({ symbol: target.symbol, reason: "dado_invalido", attempts });
      continue;
    }
    rows.push({
      symbol: q.symbol,
      name: q.name,
      price: q.price,
      change: q.change,
      currency: q.currency ?? null,
      spark: q.spark ? JSON.stringify(q.spark) : null,
      source: out.source,
      updatedAt: nowMs,
    });
    usedBySource[out.source] = (usedBySource[out.source] ?? 0) + 1;
  }

  if (rows.length) await deps.store.upsertQuotes(rows);
  await deps.store.addApiUsage(budget.increments(), nowMs);

  const status: QuotesJobResult["status"] =
    rows.length === 0 ? "failed" : failures.length ? "partial" : "ok";
  const result: QuotesJobResult = {
    status,
    selected: selected.length,
    fetched: rows.length,
    failures,
    usedBySource,
    durationMs: Date.now() - started,
  };
  await deps.store.recordJobRun({
    job: "quotes",
    startedAt: started,
    finishedAt: Date.now(),
    status: status as "ok" | "partial" | "failed",
    details: JSON.stringify({
      selected: result.selected,
      fetched: result.fetched,
      usedBySource,
      failures: failures.slice(0, 20),
    }),
  });
  return result;
}
