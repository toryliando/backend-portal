import { describe, expect, it } from "vitest";
import { BUDGET_RULES, periodKey } from "../domain/budget";
import { ProviderError } from "../providers/types";
import { MemoryStore } from "../store/memory";
import { runStockFundamentalsJob } from "./us-fundamentals";

const NOW = new Date("2026-12-22T21:40:00Z");
const PERIOD = periodKey(BUDGET_RULES.fmp, NOW);
const noSleep = async () => {};

const fake = async (path: string): Promise<Record<string, unknown>> => {
  const sym = /symbol=([A-Z.]+)/.exec(path)?.[1] ?? "";
  if (path.startsWith("profile"))
    return {
      price: 100,
      marketCap: 1e12,
      sector: sym === "JPM" ? "Financial Services" : "Technology",
    };
  if (path.startsWith("ratios-ttm")) {
    return {
      priceToEarningsRatioTTM: 20,
      priceToBookRatioTTM: 5,
      netProfitMarginTTM: 0.2,
      dividendPerShareTTM: 1,
      netIncomePerShareTTM: 5,
      bookValuePerShareTTM: 20,
    };
  }
  return { returnOnEquityTTM: 0.3, netDebtToEBITDATTM: 1.5 };
};

describe("job us-fundamentals", () => {
  it("grava os 12 símbolos e conta 36 chamadas", async () => {
    const store = new MemoryStore();
    const r = await runStockFundamentalsJob(
      { store, apiKey: "k", fmpGet: fake, sleep: noSleep },
      { now: NOW },
    );
    expect(r).toMatchObject({ status: "ok", fetched: 12, failures: [] });
    expect(store.fundamentals.get("NVDA")).toMatchObject({
      source: "fmp",
      dy: 1,
      pl: 20,
      roe: 30,
      marketCap: 1000,
    });
    expect(JSON.parse(store.fundamentals.get("JPM")!.indicators).divLiqEbitda).toBeUndefined();
    expect(store.fundamentals.has("KO")).toBe(true);
    expect(store.usage.get(`fmp|${PERIOD}`)).toBe(36);
  });
  it("sem chave: skipped, sem chamadas nem escrita", async () => {
    const store = new MemoryStore();
    const r = await runStockFundamentalsJob(
      { store, apiKey: "", fmpGet: fake, sleep: noSleep },
      { now: NOW },
    );
    expect(r.status).toBe("skipped");
    expect(store.fundamentals.size).toBe(0);
  });
  it("falha de um símbolo vira partial", async () => {
    const store = new MemoryStore();
    const fmpGet = async (p: string) => {
      if (p.includes("symbol=LLY")) throw new ProviderError("fmp", "not_found", "x");
      return fake(p);
    };
    const r = await runStockFundamentalsJob(
      { store, apiKey: "k", fmpGet, sleep: noSleep },
      { now: NOW },
    );
    expect(r.status).toBe("partial");
    expect(r.failures).toEqual([{ symbol: "LLY", reason: "not_found" }]);
    expect(store.fundamentals.has("LLY")).toBe(false);
  });
  it("sem orçamento não chama o FMP", async () => {
    const store = new MemoryStore();
    store.usage.set(`fmp|${PERIOD}`, 10_000);
    let calls = 0;
    const fmpGet = async (p: string) => {
      calls++;
      return fake(p);
    };
    const r = await runStockFundamentalsJob(
      { store, apiKey: "k", fmpGet, sleep: noSleep },
      { now: NOW },
    );
    expect(calls).toBe(0);
    expect(r.status).toBe("failed");
    expect(r.failures.every((f) => f.reason === "orcamento")).toBe(true);
  });
});
