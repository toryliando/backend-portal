import { describe, expect, it } from "vitest";
import { BUDGET_RULES, periodKey } from "../domain/budget";
import { ProviderError } from "../providers/types";
import type { Candle } from "../providers/yahoo-history";
import { MemoryStore } from "../store/memory";
import { runHistoryJob } from "./history";

const NOW = new Date("2026-12-21T21:40:00Z");
const PERIOD = periodKey(BUDGET_RULES.yahoo, NOW);
const DAY = 86_400;
const mk = (n: number, step = DAY): Candle[] =>
  Array.from({ length: n }, (_, i) => ({
    t: 1_700_000_000 + i * step,
    c: 10 + i * 0.01,
    h: 10.1 + i * 0.01,
    l: 9.9 + i * 0.01,
    v: 1_000_000,
  }));
const ok = async (_s: string, range: string): Promise<Candle[]> =>
  range === "1y" ? mk(250) : range === "5y" ? mk(260, 7 * DAY) : mk(120, 30 * DAY);
const noSleep = async () => {};

describe("job history", () => {
  it("grava 5 snapshots por ativo, as estatísticas e conta as chamadas", async () => {
    const store = new MemoryStore();
    const r = await runHistoryJob(
      { store, fetchChart: ok, sleep: noSleep },
      { now: NOW, symbols: ["PETR4", "NVDA"] },
    );
    expect(r).toMatchObject({ status: "ok", selected: 2, ok: 2, snapshots: 10, failures: [] });
    expect(store.snapshots.has("history:PETR4:1m")).toBe(true);
    expect(store.snapshots.has("history:NVDA:max")).toBe(true);
    const p = store.priceStats.get("PETR4")!;
    expect(p.high52).toBeCloseTo(10.1 + 249 * 0.01, 3);
    expect(p.volume).toBeGreaterThan(10);
    expect(store.usage.get(`yahoo|${PERIOD}`)).toBe(6);
    expect(store.runs[0]?.job).toBe("history");
  });

  it("falha de um ativo vira partial e não derruba os outros", async () => {
    const store = new MemoryStore();
    const fetchChart = async (s: string, range: string, i: string) => {
      if (s === "NVDA") throw new ProviderError("yahoo", "not_found", "x");
      return ok(s, range, i as never);
    };
    const r = await runHistoryJob(
      { store, fetchChart, sleep: noSleep },
      { now: NOW, symbols: ["PETR4", "NVDA"] },
    );
    expect(r.status).toBe("partial");
    expect(r.failures).toEqual([{ symbol: "NVDA", reason: "not_found" }]);
    expect(store.snapshots.has("history:PETR4:1a")).toBe(true);
    expect(store.snapshots.has("history:NVDA:1a")).toBe(false);
  });

  it("3 falhas de infraestrutura seguidas abortam o resto", async () => {
    const store = new MemoryStore();
    let calls = 0;
    const fetchChart = async (): Promise<Candle[]> => {
      calls++;
      throw new ProviderError("yahoo", "rate_limited", "429");
    };
    const r = await runHistoryJob(
      { store, fetchChart, sleep: noSleep },
      { now: NOW, symbols: ["PETR4", "VALE3", "ITUB4", "BBDC4", "BBAS3"] },
    );
    expect(calls).toBe(3);
    expect(r.status).toBe("failed");
    expect(r.failures.map((f) => f.reason)).toEqual([
      "rate_limited",
      "rate_limited",
      "rate_limited",
      "abortado",
      "abortado",
    ]);
  });

  it("sem orçamento não chama o Yahoo", async () => {
    const store = new MemoryStore();
    store.usage.set(`yahoo|${PERIOD}`, 10_000_000);
    let calls = 0;
    const fetchChart = async (): Promise<Candle[]> => {
      calls++;
      return mk(250);
    };
    const r = await runHistoryJob(
      { store, fetchChart, sleep: noSleep },
      { now: NOW, symbols: ["PETR4"] },
    );
    expect(calls).toBe(0);
    expect(r.status).toBe("failed");
    expect(r.failures[0]?.reason).toBe("orcamento");
  });
});
