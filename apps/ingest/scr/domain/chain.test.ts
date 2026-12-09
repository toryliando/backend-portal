import { describe, expect, it } from "vitest";
import { BudgetGuard } from "./budget";
import { CircuitBreaker, RateGate, fetchWithFallback, type ChainDeps } from "./chain";
import {
  ProviderError,
  type ProviderErrorKind,
  type ProviderId,
  type QuoteProvider,
  type Target,
} from "../providers/types";

const target: Target = {
  symbol: "PETR4",
  name: "Petrobras PN",
  group: "b3",
  ids: { yahoo: "PETR4.SA", brapi: "PETR4", hgbrasil: "B3:PETR4" },
  chain: ["yahoo", "brapi", "hgbrasil"],
};

function fake(id: ProviderId, fail?: ProviderErrorKind): QuoteProvider & { calls: number } {
  const p = {
    id,
    minIntervalMs: 0,
    calls: 0,
    async fetchQuote() {
      p.calls++;
      if (fail) throw new ProviderError(id, fail, "x");
      return { price: 10, change: 1, asOf: 0 };
    },
  };
  return p;
}

const deps = (
  providers: ChainDeps["providers"],
  budget = new BudgetGuard(new Date("2026-11-16T15:00:00Z")),
): ChainDeps => ({
  providers,
  budget,
  breaker: new CircuitBreaker(3),
  gate: new RateGate(Date.now, async () => {}),
});

describe("fetchWithFallback", () => {
  it("cai para o próximo provedor em rate_limited", async () => {
    const y = fake("yahoo", "rate_limited");
    const b = fake("brapi");
    const out = await fetchWithFallback(target, deps({ yahoo: y, brapi: b }));
    expect(out.ok && out.source).toBe("brapi");
    expect(out.attempts.map((a) => a.outcome)).toEqual(["rate_limited", "ok"]);
  });

  it("not_found cai para o próximo sem abrir o disjuntor", async () => {
    const y = fake("yahoo", "not_found");
    const d = deps({ yahoo: y, brapi: fake("brapi") });
    await fetchWithFallback(target, d);
    await fetchWithFallback(target, d);
    await fetchWithFallback(target, d);
    await fetchWithFallback(target, d);
    expect(y.calls).toBe(4);
  });

  it("disjuntor abre após 3 bloqueios seguidos e pula o provedor", async () => {
    const y = fake("yahoo", "rate_limited");
    const d = deps({ yahoo: y, brapi: fake("brapi") });
    for (let i = 0; i < 5; i++) await fetchWithFallback(target, d);
    expect(y.calls).toBe(3);
  });

  it("pula provedor com orçamento esgotado", async () => {
    const budget = new BudgetGuard(
      new Date("2026-11-16T15:00:00Z"),
      new Map([["yahoo|2026-11-16", 2400]]),
    );
    const y = fake("yahoo");
    const out = await fetchWithFallback(target, deps({ yahoo: y, brapi: fake("brapi") }, budget));
    expect(y.calls).toBe(0);
    expect(out.attempts[0]?.outcome).toBe("budget_exhausted");
    expect(out.ok && out.source).toBe("brapi");
  });

  it("sem credencial/ID registra e segue; sem nenhuma fonte retorna ok:false", async () => {
    const out = await fetchWithFallback(target, deps({}));
    expect(out.ok).toBe(false);
    expect(out.attempts.every((a) => a.outcome === "no_credentials")).toBe(true);
  });
});
