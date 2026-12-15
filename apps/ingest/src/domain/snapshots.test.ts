import { describe, expect, it } from "vitest";
import { UNIVERSE } from "@portal/contracts";
import { buildMarket, buildSnapshots, buildTicker } from "./snapshots";
import type { QuoteRow } from "../store/types";

const q = (
  symbol: string,
  price: number,
  change: number,
  currency: string | null = null,
  spark: number[] | null = null,
): QuoteRow => ({
  symbol,
  name: `${symbol} nome`,
  price,
  change,
  currency,
  spark: spark ? JSON.stringify(spark) : null,
  source: "t",
  updatedAt: 1,
});

const acoes = UNIVERSE.filter((a) => a.cls === "acoes").map((a) => a.symbol); // 15

describe("ticker", () => {
  it("segue a ordem do frontend, renomeia Selic, omite ausentes e não envia spark", () => {
    const rows = [
      q("SELIC", 13.75, 0),
      q("IBOV", 128734, 0.84, null, [1, 2]),
      q("USD/BRL", 5.42, -0.38, "R$"),
      q("BTC", 50757, 8.47, "US$"),
    ];
    const t = buildTicker(rows);
    expect(t.map((x) => x.symbol)).toEqual(["USD/BRL", "IBOV", "BTC", "SELIC"]);
    expect(t.find((x) => x.symbol === "SELIC")?.name).toBe("Selic");
    expect(t.every((x) => x.spark === undefined)).toBe(true);
    expect(t[0]?.currency).toBe("R$");
  });
});

describe("mercado", () => {
  const rows = [
    ...acoes.map((s, i) => q(s, 10 + i, i, "R$", [1, 2, 3])),
    q("IBOV", 128734.4, 0.84),
  ];

  it("top 5 altas/baixas sem sobreposição e índice formatado em pt-BR", () => {
    const m = buildMarket("acoes", rows)!;
    expect(m.gainers.map((x) => x.symbol)).toEqual([14, 13, 12, 11, 10].map((i) => acoes[i]));
    expect(m.losers.map((x) => x.symbol)).toEqual([0, 1, 2, 3, 4].map((i) => acoes[i]));
    expect(m.index).toEqual({ name: "IBOV", value: "128.734", change: 0.84 });
    expect(m.gainers[0]?.spark).toEqual([1, 2, 3]);
  });
  it("índice indisponível vira '—' sem derrubar o card; BDRs usam a média", () => {
    const fiis = UNIVERSE.filter((a) => a.cls === "fiis").map((a, i) => q(a.symbol, 100, i));
    expect(buildMarket("fiis", fiis)?.index).toEqual({ name: "IFIX", value: "—", change: 0 });
    const bdrs = UNIVERSE.filter((a) => a.cls === "bdrs").map((a, i) =>
      q(a.symbol, 50, i % 2 === 0 ? 2 : -2),
    );
    expect(buildMarket("bdrs", bdrs)?.index).toEqual({ name: "Média BDRs", value: "—", change: 0 });
  });
  it("poucos ativos = sem snapshot", () => {
    expect(buildMarket("acoes", rows.slice(0, 3))).toBeNull();
  });
});

describe("buildSnapshots", () => {
  it("gera só o que tem dado, com chaves e prazo", () => {
    const now = new Date("2026-11-16T15:00:00Z");
    const snaps = buildSnapshots([...acoes.map((s, i) => q(s, 10, i)), q("BTC", 1, 1, "US$")], now);
    expect(snaps.map((s) => s.key)).toEqual(["ticker", "market:acoes"]);
    expect(snaps.every((s) => s.freshUntil > now.getTime() && s.updatedAt === now.getTime())).toBe(
      true,
    );
  });
});
