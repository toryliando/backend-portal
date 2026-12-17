import { describe, expect, it } from "vitest";
import { mapAcao, mapFii } from "./fundamentals";

const acao = {
  cotacao: "40,00",
  pl: "5,00",
  pvp: "1,50",
  divyield: "12,00%",
  evebitda: "3,00",
  mrgliq: "20,00%",
  roe: "30,00%",
  liq2meses: "400.000.000,00",
  patrimliq: "400.000.000.000,00",
  divliqpatrim: "0,50",
};

describe("mapAcao", () => {
  it("mapeia e deriva valor de mercado, LPA, VPA e Dív.Líq/EBITDA", () => {
    const m = mapAcao(acao, "Petróleo e Gás")!;
    expect(m).toMatchObject({
      dy: 12,
      pl: 5,
      pvp: 1.5,
      margin: 20,
      roe: 30,
      marketCap: 600,
      volume: 400,
      vacancy: null,
    });
    expect(m.extra.lpa).toBeCloseTo(8, 6);
    expect(m.extra.vpa).toBeCloseTo(26.666667, 5);
    expect(m.extra.divLiqEbitda).toBeCloseTo(0.75, 6);
  });
  it("P/L <= 0 vira null (sem LPA) e financeiras não têm Dív.Líq/EBITDA", () => {
    const m = mapAcao({ ...acao, pl: "-3,20" }, "Financeiro e Bancos")!;
    expect(m.pl).toBeNull();
    expect(m.extra.lpa).toBeUndefined();
    expect(m.extra.divLiqEbitda).toBeUndefined();
    expect(m.extra.vpa).toBeCloseTo(26.666667, 5);
    expect(mapAcao({ ...acao, mrgliq: "0,00%" }, "Financeiro e Bancos")!.margin).toBeNull();
  });
  it("sem cotação ou sem DY a linha é inválida", () => {
    expect(mapAcao({ ...acao, cotacao: "-" }, "x")).toBeNull();
    expect(mapAcao({ ...acao, divyield: "" }, "x")).toBeNull();
  });
});

describe("mapFii", () => {
  const fii = {
    cotacao: "100,00",
    dividendyield: "9,60%",
    pvp: "0,80",
    valordemercado: "4.000.000.000,00",
    liquidez: "5.000.000,00",
    vacanciamedia: "4,50%",
  };
  it("mapeia tijolo: VPA, patrimônio, rendimento médio mensal e vacância", () => {
    const m = mapFii(fii, "FII - Logística")!;
    expect(m).toMatchObject({
      dy: 9.6,
      pl: null,
      pvp: 0.8,
      margin: null,
      roe: null,
      marketCap: 4,
      volume: 5,
      vacancy: 4.5,
    });
    expect(m.extra.vpa).toBeCloseTo(125, 6);
    expect(m.extra.patrimonioBi).toBeCloseTo(5, 6);
    expect(m.extra.rendMensal).toBeCloseTo(0.8, 6);
  });
  it("FII de papel não tem vacância física", () => {
    expect(mapFii(fii, "FII - Papel (CRI)")!.vacancy).toBeNull();
  });
});
