import { describe, expect, it } from "vitest";
import { UNIVERSE } from "@portal/contracts";
import type { FundamentalsRow, QuoteRow } from "../store/types";
import { buildAssetDetail, buildScreenerRows } from "./screener";

const find = (s: string) => UNIVERSE.find((a) => a.symbol === s)!;
const quote = (symbol: string, price: number): QuoteRow => ({
  symbol,
  name: "x",
  price,
  change: 0,
  currency: null,
  spark: null,
  source: "t",
  updatedAt: 1,
});
const nvda: FundamentalsRow = {
  symbol: "NVDA",
  dy: 0.03,
  pl: 14.5,
  pvp: 12.25,
  margin: 62.53,
  roe: 106.67,
  marketCap: 3252.9,
  volume: null,
  vacancy: null,
  low52: null,
  high52: null,
  indicators: JSON.stringify({ lpa: 9.6, vpa: 11.06, divLiqEbitda: -0.3 }),
  source: "fmp",
  updatedAt: 1,
};

describe("screener de stocks e BDRs", () => {
  it("o BDR usa os fundamentos da ação original, sem valor de mercado", () => {
    const rows = buildScreenerRows([quote("NVDA", 140), quote("NVDC34", 16)], [nvda]);
    const stock = rows.find((r) => r.symbol === "NVDA")!;
    const bdr = rows.find((r) => r.symbol === "NVDC34")!;
    expect(stock).toMatchObject({ cls: "stocks", marketCap: 3252.9, pl: 14.5 });
    expect(stock).not.toHaveProperty("underlying");
    expect(bdr).toMatchObject({
      cls: "bdrs",
      marketCap: null,
      pl: 14.5,
      roe: 106.67,
      underlying: "NVDA",
    });
  });
  it("sem fundamentos da origem o BDR fica fora da lista", () => {
    expect(buildScreenerRows([quote("NVDC34", 16)], []).map((r) => r.symbol)).toEqual([]);
  });
  it("detalhe: stock com LPA e VPA; BDR com sufixo da origem e sem LPA, VPA e valor de mercado", () => {
    const s = buildAssetDetail(find("NVDA"), quote("NVDA", 140), nvda)!;
    expect(s.marketCap).toBe("3.252,9 bi");
    expect(s.indicators).toMatchObject({
      "LPA (Lucro por Ação)": "9,60",
      "VPA (Valor Patr./Ação)": "11,06",
    });
    const b = buildAssetDetail(find("NVDC34"), quote("NVDC34", 16), nvda)!;
    expect(b.marketCap).toBeNull();
    expect(b.indicators).toEqual({
      "P/L · NVDA": "14,50",
      "Dividend Yield · NVDA": "0,03%",
      "P/VP · NVDA": "12,25",
      "ROE · NVDA": "106,67%",
      "Margem líquida · NVDA": "62,53%",
      "Dív. Líq. / EBITDA · NVDA": "-0,30",
    });
  });
});
