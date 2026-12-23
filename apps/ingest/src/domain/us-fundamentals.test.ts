import { describe, expect, it } from "vitest";
import { mapUsStock, usFundamentalSymbols } from "./us-fundamentals";

const profile = { price: 140, marketCap: 3.2529e12, sector: "Technology" };
const ratios = {
  priceToEarningsRatioTTM: 14.5,
  priceToBookRatioTTM: 12.25,
  netProfitMarginTTM: 0.6253,
  dividendPerShareTTM: 0.04,
  netIncomePerShareTTM: 9.6,
  bookValuePerShareTTM: 11.06,
};
const metrics = { returnOnEquityTTM: 1.0667, netDebtToEBITDATTM: -0.3 };

describe("mapUsStock", () => {
  it("converte frações em %, calcula o DY pelos dividendos e o valor de mercado em bilhões", () => {
    const m = mapUsStock(profile, ratios, metrics)!;
    expect(m.dy).toBeCloseTo(0.0286, 3);
    expect(m).toMatchObject({ pl: 14.5, pvp: 12.25, volume: null, vacancy: null });
    expect(m.margin).toBeCloseTo(62.53, 2);
    expect(m.roe).toBeCloseTo(106.67, 2);
    expect(m.marketCap).toBeCloseTo(3252.9, 1);
    expect(m.extra).toEqual({ lpa: 9.6, vpa: 11.06, divLiqEbitda: -0.3 });
  });
  it("banco não tem Dív. Líq./EBITDA e P/L negativo vira null", () => {
    const m = mapUsStock(
      { ...profile, sector: "Financial Services" },
      { ...ratios, priceToEarningsRatioTTM: -4 },
      metrics,
    )!;
    expect(m.extra.divLiqEbitda).toBeUndefined();
    expect(m.pl).toBeNull();
  });
  it("sem preço a linha é inválida", () => {
    expect(mapUsStock({ marketCap: 1e12 }, ratios, metrics)).toBeNull();
  });
});

describe("símbolos", () => {
  it("10 stocks mais KO e DIS (ações originais de COCA34 e DISB34)", () => {
    const s = usFundamentalSymbols();
    expect(s).toHaveLength(12);
    expect(s).toEqual(expect.arrayContaining(["NVDA", "JPM", "LLY", "KO", "DIS"]));
  });
});
