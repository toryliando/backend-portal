import { UNIVERSE } from "@portal/contracts";
import { BUDGET_RULES, periodKey } from "../domain/budget";
import { mapAcao, mapFii } from "../domain/fundamentals";
import { fetchFundamentusHtml, parseFundamentusTable } from "../providers/fundamentus";
import type { FundamentalsRow, Store } from "../store/types";

export interface FundamentalsJobDeps {
  store: Store;
  fetchHtml?: (path: string) => Promise<string>;
  minRows?: number; // proteção: tabela menor que isso = layout do site mudou
}

export interface FundamentalsJobResult {
  status: "ok" | "partial" | "failed";
  fetched: number;
  failures: { symbol: string; reason: string }[];
  durationMs: number;
  error?: string;
}

export async function runFundamentalsJob(
  deps: FundamentalsJobDeps,
  opts: { now: Date },
): Promise<FundamentalsJobResult> {
  const started = Date.now();
  const nowMs = opts.now.getTime();
  const fetchHtml = deps.fetchHtml ?? fetchFundamentusHtml;
  const minRows = deps.minRows ?? 100;
  const period = periodKey(BUDGET_RULES.fundamentus, opts.now);

  const finish = async (res: FundamentalsJobResult) => {
    await deps.store.recordJobRun({
      job: "fundamentals",
      startedAt: started,
      finishedAt: Date.now(),
      status: res.status,
      details: JSON.stringify({
        fetched: res.fetched,
        error: res.error,
        failures: res.failures.slice(0, 30),
      }),
    });
    return res;
  };

  let acoesHtml = "";
  let fiisHtml = "";
  let attempts = 0;
  try {
    attempts++;
    acoesHtml = await fetchHtml("resultado.php");
    attempts++;
    fiisHtml = await fetchHtml("fii_resultado.php");
  } catch (e) {
    await deps.store.addApiUsage([{ provider: "fundamentus", period, count: attempts }], nowMs);
    return finish({
      status: "failed",
      fetched: 0,
      failures: [],
      durationMs: Date.now() - started,
      error: e instanceof Error ? e.message : String(e),
    });
  }
  await deps.store.addApiUsage([{ provider: "fundamentus", period, count: attempts }], nowMs);

  const acoes = parseFundamentusTable(acoesHtml);
  const fiis = parseFundamentusTable(fiisHtml);
  if (acoes.size < minRows || fiis.size < minRows) {
    return finish({
      status: "failed",
      fetched: 0,
      failures: [],
      durationMs: Date.now() - started,
      error: `tabela do Fundamentus menor que o esperado (ações=${acoes.size}, FIIs=${fiis.size}): o layout mudou?`,
    });
  }

  const rows: FundamentalsRow[] = [];
  const failures: FundamentalsJobResult["failures"] = [];
  for (const a of UNIVERSE) {
    if (a.cls !== "acoes" && a.cls !== "fiis") continue;
    const row = (a.cls === "acoes" ? acoes : fiis).get(a.symbol);
    if (!row) {
      failures.push({ symbol: a.symbol, reason: "ausente" });
      continue;
    }
    const v = a.cls === "acoes" ? mapAcao(row, a.sector) : mapFii(row, a.sector);
    if (!v) {
      failures.push({ symbol: a.symbol, reason: "invalido" });
      continue;
    }
    rows.push({
      symbol: a.symbol,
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
      source: "fundamentus",
      updatedAt: nowMs,
    });
  }

  if (rows.length) await deps.store.upsertFundamentals(rows);
  const status = rows.length === 0 ? "failed" : failures.length ? "partial" : "ok";
  return finish({ status, fetched: rows.length, failures, durationMs: Date.now() - started });
}
