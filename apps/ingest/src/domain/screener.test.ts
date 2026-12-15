import { describe, expect, it } from "vitest";
import { UNIVERSE } from "@portal/contracts";
import { buildAssetDetail, buildExtraSnapshots, buildScreenerRows } from "./screener";
import type { FundamentalsRow, QuoteRow } from "../store/types";

const quote = (
  symbol: string,
  price: number,
  change: number,
  spark: number[] | null = null,
): QuoteRow => ({
  symbol,
  name: "x",
  price,
  change,
  currency: "R$",
  spark: spark ? JSON.stringify(spark) : null,
  source: "t",
  updatedAt: 1,
});
const fund = (symbol: string, over: Partial<FundamentalsRow> = {}): FundamentalsRow => ({
  symbol,
  dy: 12.346,
  pl: 5.004,
  pvp: 1.5,
  margin: 20,
  roe: 30,
  marketCap: 600.04,
  volume: 400,
  vacancy: null,
  low52: null,
  high52: null,
  indicators: JSON.stringify({ lpa: 8, vpa: 26.6667, divLiqEbitda: 0.75 }),
  source: "t",
  updatedAt: 1,
  ...over,
});
const find = (s: string) => UNIVERSE.find((a) => a.symbol === s)!;

describe("screener", () => {
  it("só entram ativos com cotação E fundamentos; números arredondados", () => {
    const rows = buildScreenerRows(
      [quote("PETR4", 41.58, 1.39), quote("VALE3", 57.3, -0.8), quote("NVDC34", 15, -2)],
      [fund("PETR4"), fund("HGLG11")],
    );
    expect(rows.map((r) => r.symbol)).toEqual(["PETR4"]);
    expect(rows[0]).toMatchObject({
      cls: "acoes",
      market: "Ações B3",
      sector: "Petróleo e Gás",
      currency: "R$",
      price: 41.58,
      change: 1.39,
      dy: 12.35,
      pl: 5,
      pvp: 1.5,
      margin: 20,
      roe: 30,
      marketCap: 600.04,
      volume: 400,
    });
    expect(rows[0]).not.toHaveProperty("vacancy");
  });
});

describe("detalhe do ativo", () => {
  it("ação: indicadores formatados em pt-BR", () => {
    const d = buildAssetDetail(
      find("PETR4"),
      quote("PETR4", 41.58, 1.39, [40, 41, 41.58]),
      fund("PETR4"),
    )!;
    expect(d).toMatchObject({
      symbol: "PETR4",
      name: "Petrobras PN",
      market: "Ações B3",
      sector: "Petróleo e Gás",
      currency: "R$",
      price: 41.58,
      change: 1.39,
      low52: null,
      high52: null,
      volume: "400,0 mi",
      marketCap: "600,0 bi",
      series: [40, 41, 41.58],
    });
    expect(d.indicators).toEqual({
      "P/L": "5,00",
      "Dividend Yield": "12,35%",
      "P/VP": "1,50",
      ROE: "30,00%",
      "Margem líquida": "20,00%",
      "Dív. Líq. / EBITDA": "0,75",
      "LPA (Lucro por Ação)": "8,00",
      "VPA (Valor Patr./Ação)": "26,67",
    });
  });

  it("FII: indicadores próprios e série mínima quando não há spark", () => {
    const f = fund("HGLG11", {
      dy: 9.6,
      pl: null,
      pvp: 0.8,
      margin: null,
      roe: null,
      marketCap: 4,
      volume: 5,
      vacancy: 4.5,
      indicators: JSON.stringify({ vpa: 125, patrimonioBi: 5, rendMensal: 0.8 }),
    });
    const d = buildAssetDetail(find("HGLG11"), quote("HGLG11", 162.3, 0.5), f)!;
    expect(d.indicators).toEqual({
      "Dividend Yield": "9,60%",
      "P/VP": "0,80",
      "Rendimento médio mensal (12m)": "R$ 0,80",
      "Vacância física": "4,50%",
      "Patrimônio líquido": "R$ 5,00 bi",
      "Liquidez diária": "R$ 5,0 mi",
      "VPA (Valor Patrimonial)": "R$ 125,00",
    });
    expect(d.series).toEqual([162.3, 162.3]);
  });

  it("BDR sem fundamentos: indicadores vazios e volume/valor de mercado null", () => {
    const d = buildAssetDetail(find("NVDC34"), quote("NVDC34", 15.24, -2.37, [1, 2]))!;
    expect(d.indicators).toEqual({});
    expect(d).toMatchObject({ market: "BDRs", currency: "R$", volume: null, marketCap: null });
  });
});

describe("snapshots extras", () => {
  it("gera screener:all e um asset:SYMBOL por ativo com cotação", () => {
    const now = new Date("2026-12-11T15:00:00Z");
    const snaps = buildExtraSnapshots(
      [quote("PETR4", 1, 0, [1, 2]), quote("NVDA", 5, 1)],
      [fund("PETR4")],
      now,
    );
    expect(snaps.map((s) => s.key).sort()).toEqual(["asset:NVDA", "asset:PETR4", "screener:all"]);
    expect(snaps.every((s) => s.freshUntil > now.getTime() && s.updatedAt === now.getTime())).toBe(
      true,
    );
    expect(JSON.parse(snaps.find((s) => s.key === "screener:all")!.json)).toHaveLength(1);
  });
});
