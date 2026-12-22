import { describe, expect, it } from "vitest";
import { UNIVERSE } from "@portal/contracts";
import type { FundamentalsRow, PriceStatsRow, QuoteRow } from "../store/types";
import { buildAssetDetail, buildExtraSnapshots } from "./screener";

const find = (s: string) => UNIVERSE.find((a) => a.symbol === s)!;
const quote = (symbol: string, price: number): QuoteRow => ({
  symbol,
  name: "x",
  price,
  change: 0,
  currency: "R$",
  spark: null,
  source: "t",
  updatedAt: 1,
});
const stats = (symbol: string, over: Partial<PriceStatsRow> = {}): PriceStatsRow => ({
  symbol,
  low52: 100,
  high52: 160,
  volume: 35.44,
  updatedAt: 1,
  ...over,
});
const fund = (symbol: string, over: Partial<FundamentalsRow> = {}): FundamentalsRow => ({
  symbol,
  dy: 12,
  pl: 5,
  pvp: 1.5,
  margin: 20,
  roe: 30,
  marketCap: 600,
  volume: 400,
  vacancy: null,
  low52: 90,
  high52: 170,
  indicators: "{}",
  source: "t",
  updatedAt: 1,
  ...over,
});

describe("detalhe do ativo com estatísticas de preço", () => {
  it("stock sem fundamentos: 52 semanas e volume vêm do histórico", () => {
    const d = buildAssetDetail(find("NVDA"), quote("NVDA", 140), undefined, stats("NVDA"))!;
    expect(d).toMatchObject({ low52: 100, high52: 160, volume: "35,4 mi", marketCap: null });
    expect(d.indicators).toEqual({});
  });
  it("o volume do Fundamentus tem prioridade, e as 52 semanas vêm do histórico", () => {
    const d = buildAssetDetail(find("PETR4"), quote("PETR4", 41), fund("PETR4"), stats("PETR4"))!;
    expect(d).toMatchObject({ volume: "400,0 mi", low52: 100, high52: 160 });
  });
  it("buildExtraSnapshots repassa as estatísticas para o snapshot do ativo", () => {
    const now = new Date("2026-12-21T15:00:00Z");
    const snaps = buildExtraSnapshots([quote("NVDA", 140)], [], now, [stats("NVDA")]);
    const asset = JSON.parse(snaps.find((s) => s.key === "asset:NVDA")!.json);
    expect(asset).toMatchObject({ low52: 100, high52: 160 });
  });
});
