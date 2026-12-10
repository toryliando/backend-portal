import { describe, expect, it } from "vitest";
import { BUDGET_RULES, BudgetGuard, periodKey } from "./budget";

const now = new Date("2026-11-16T15:00:00Z");

describe("períodos", () => {
  it("mês e dia em America/Sao_Paulo", () => {
    expect(periodKey(BUDGET_RULES.coingecko, now)).toBe("2026-11");
    expect(periodKey(BUDGET_RULES.brapi, now)).toBe("2026-11-16");
    expect(periodKey(BUDGET_RULES.hgbrasil, now)).toBe("2026-11-16");
    expect(periodKey(BUDGET_RULES.bcb, now)).toBe("-");
    // 01:00 UTC do dia 17 ainda é dia 16 no Brasil
    expect(periodKey(BUDGET_RULES.hgbrasil, new Date("2026-11-17T01:00:00Z"))).toBe("2026-11-16");
  });
});

describe("BudgetGuard", () => {
  it("brapi: teto de 26 chamadas/dia (80% de 33)", () => {
    const g = new BudgetGuard(now, new Map([["brapi|2026-11-16", 25]]));
    expect(g.tryConsume("brapi")).toBe(true);
    expect(g.tryConsume("brapi")).toBe(false);
  });
  it("hgbrasil: teto de 24 chamadas/dia (80% de 30)", () => {
    const g = new BudgetGuard(now, new Map([["hgbrasil|2026-11-16", 23]]));
    expect(g.tryConsume("hgbrasil")).toBe(true);
    expect(g.tryConsume("hgbrasil")).toBe(false);
  });
  it("conta o consumo da execução e expõe incrementos", () => {
    const g = new BudgetGuard(now);
    g.tryConsume("hgbrasil");
    g.tryConsume("hgbrasil");
    g.tryConsume("bcb");
    expect(g.increments()).toEqual([{ provider: "hgbrasil", period: "2026-11-16", count: 2 }]);
  });
  it("provedor sem cota (bcb) nunca bloqueia", () => {
    const g = new BudgetGuard(now);
    for (let i = 0; i < 10000; i++) expect(g.tryConsume("bcb")).toBe(true);
  });
});
