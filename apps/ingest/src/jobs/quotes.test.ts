import { describe, expect, it } from "vitest";
import { runQuotesJob } from "./quotes";
import { MemoryStore } from "../store/memory";
import {
  ProviderError,
  type ProviderId,
  type QuoteProvider,
  type Target,
} from "../providers/types";

const targets: Target[] = [
  {
    symbol: "PETR4",
    name: "Petrobras PN",
    currency: "R$",
    group: "b3",
    ids: { yahoo: "PETR4.SA", brapi: "PETR4" },
    chain: ["yahoo", "brapi"],
  },
  {
    symbol: "BTC",
    name: "Bitcoin",
    currency: "US$",
    group: "crypto",
    ids: { coingecko: "bitcoin" },
    chain: ["coingecko"],
  },
];

function provider(id: ProviderId, impl?: () => never): QuoteProvider & { calls: number } {
  const p = {
    id,
    minIntervalMs: 0,
    calls: 0,
    async fetchQuote() {
      p.calls++;
      if (impl) impl();
      return { price: 10, change: 1.5, asOf: 0 };
    },
  };
  return p;
}

const SAT = new Date("2026-11-14T15:00:00Z");
const MON_OPEN = new Date("2026-11-16T15:00:00Z");
const run = (
  store: MemoryStore,
  providers: Partial<Record<ProviderId, QuoteProvider>>,
  now: Date,
  extra = {},
) => runQuotesJob({ store, providers, targets, sleep: async () => {} }, { now, ...extra });

function seeded() {
  const s = new MemoryStore();
  for (const t of targets)
    s.quotes.set(t.symbol, {
      symbol: t.symbol,
      name: t.name,
      price: 1,
      change: 0,
      currency: null,
      spark: null,
      source: "x",
      updatedAt: 1,
    });
  return s;
}

describe("job quotes", () => {
  it("fora do pregão com tudo no banco: não chama provedor nenhum e não grava", async () => {
    const store = seeded();
    const y = provider("yahoo");
    const cg = provider("coingecko");
    // só b3 no escopo: fechado no sábado
    const r = await run(store, { yahoo: y, coingecko: cg }, SAT, { groups: ["b3"] });
    expect(r.status).toBe("skipped");
    expect(y.calls + cg.calls).toBe(0);
    expect(store.runs).toHaveLength(0);
    expect(r.durationMs).toBeLessThan(5000);
  });

  it("sábado: só o cripto (24/7) é buscado", async () => {
    const store = seeded();
    const y = provider("yahoo");
    const cg = provider("coingecko");
    const r = await run(store, { yahoo: y, coingecko: cg }, SAT);
    expect(r.selected).toBe(1);
    expect(y.calls).toBe(0);
    expect(cg.calls).toBe(1);
    expect(store.quotes.get("BTC")?.price).toBe(10);
  });

  it("partida a frio: busca mesmo com o mercado fechado", async () => {
    const store = new MemoryStore();
    const r = await run(store, { yahoo: provider("yahoo"), coingecko: provider("coingecko") }, SAT);
    expect(r.selected).toBe(2);
    expect(store.quotes.size).toBe(2);
  });

  it("--force ignora a janela; pregão aberto busca tudo", async () => {
    const forced = await run(
      seeded(),
      { yahoo: provider("yahoo"), coingecko: provider("coingecko") },
      SAT,
      { force: true },
    );
    expect(forced.selected).toBe(2);
    const open = await run(
      seeded(),
      { yahoo: provider("yahoo"), coingecko: provider("coingecko") },
      MON_OPEN,
    );
    expect(open.selected).toBe(2);
  });

  it("fallback para brapi quando o Yahoo é bloqueado; registra uso e job_run", async () => {
    const store = new MemoryStore();
    const blocked = provider("yahoo", () => {
      throw new ProviderError("yahoo", "rate_limited", "x");
    });
    const r = await run(
      store,
      { yahoo: blocked, brapi: provider("brapi"), coingecko: provider("coingecko") },
      MON_OPEN,
    );
    expect(r.status).toBe("ok");
    expect(store.quotes.get("PETR4")?.source).toBe("brapi");
    expect(store.usage.get("brapi|2026-11-16")).toBe(1);
    expect(store.runs[0]?.status).toBe("ok");
  });

  it("tudo falha = failed; dado absurdo é rejeitado", async () => {
    const down = provider("yahoo", () => {
      throw new ProviderError("yahoo", "network", "x");
    });
    const r = await run(new MemoryStore(), { yahoo: down }, MON_OPEN);
    expect(r.status).toBe("failed");
    const crazy: QuoteProvider = {
      id: "yahoo",
      minIntervalMs: 0,
      fetchQuote: async () => ({ price: 10, change: 400, asOf: 0 }),
    };
    const r2 = await run(new MemoryStore(), { yahoo: crazy }, MON_OPEN, { groups: ["b3"] });
    expect(r2.failures[0]?.reason).toBe("dado_invalido");
  });

  it("respeita refreshMinutes: não busca de novo antes da hora", async () => {
    const idx: Target = {
      symbol: "IFIX",
      name: "IFIX",
      group: "b3",
      ids: { brapi: "^IFIX" },
      chain: ["brapi"],
      refreshMinutes: 150,
    };
    const row = {
      symbol: "IFIX",
      name: "IFIX",
      price: 1,
      change: 0,
      currency: null,
      spark: null,
      source: "x",
    };
    const store = new MemoryStore();
    const b = provider("brapi");
    const go = () =>
      runQuotesJob(
        { store, providers: { brapi: b }, targets: [idx], sleep: async () => {} },
        { now: MON_OPEN },
      );

    store.quotes.set("IFIX", { ...row, updatedAt: MON_OPEN.getTime() - 30 * 60000 });
    expect((await go()).status).toBe("skipped");
    expect(b.calls).toBe(0);

    store.quotes.set("IFIX", { ...row, updatedAt: MON_OPEN.getTime() - 148 * 60000 }); // ≥ 145 min
    expect((await go()).status).toBe("ok");
    expect(b.calls).toBe(1);
  });
});
