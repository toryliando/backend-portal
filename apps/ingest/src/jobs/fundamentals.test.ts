import { describe, expect, it } from "vitest";
import { MemoryStore } from "../store/memory";
import { runFundamentalsJob } from "./fundamentals";

const ACOES_HTML = `<table><tr><th>Papel</th><th>Cotação</th><th>P/L</th><th>P/VP</th><th>Div.Yield</th><th>EV/EBITDA</th><th>Mrg. Líq.</th><th>ROE</th><th>Liq.2meses</th><th>Patrim. Líq</th><th>Dív.Líq/ Patrim.</th></tr>
<tr><td><a>PETR4</a></td><td>40,00</td><td>5,00</td><td>1,50</td><td>12,00%</td><td>3,00</td><td>20,00%</td><td>30,00%</td><td>400.000.000,00</td><td>400.000.000.000,00</td><td>0,50</td></tr></table>`;
const FII_HTML = `<table><tr><th>Papel</th><th>Segmento</th><th>Cotação</th><th>Dividend Yield</th><th>P/VP</th><th>Valor de Mercado</th><th>Liquidez</th><th>Vacância Média</th></tr>
<tr><td><a>HGLG11</a></td><td>Logística</td><td>100,00</td><td>9,60%</td><td>0,80</td><td>4.000.000.000,00</td><td>5.000.000,00</td><td>4,50%</td></tr></table>`;

const fetchHtml = async (path: string) => (path.startsWith("fii_") ? FII_HTML : ACOES_HTML);
const NOW = new Date("2026-12-11T21:40:00Z");

describe("job fundamentals", () => {
  it("grava os ativos encontrados e lista os ausentes", async () => {
    const store = new MemoryStore();
    const r = await runFundamentalsJob({ store, fetchHtml, minRows: 1 }, { now: NOW });
    expect(r.status).toBe("partial");
    expect(r.fetched).toBe(2);
    expect([...store.fundamentals.keys()].sort()).toEqual(["HGLG11", "PETR4"]);
    expect(r.failures).toHaveLength(25);
    expect(r.failures[0]?.reason).toBe("ausente");
    const petr = store.fundamentals.get("PETR4")!;
    expect(petr.marketCap).toBe(600);
    expect(JSON.parse(petr.indicators).lpa).toBeCloseTo(8, 6);
    expect(petr.updatedAt).toBe(NOW.getTime());
    expect(store.usage.get("fundamentus|2026-12-11")).toBe(2);
    expect(store.runs[0]?.job).toBe("fundamentals");
  });

  it("tabela pequena demais (layout mudou) = falha sem gravar", async () => {
    const store = new MemoryStore();
    const r = await runFundamentalsJob({ store, fetchHtml }, { now: NOW }); // minRows padrão = 100
    expect(r.status).toBe("failed");
    expect(store.fundamentals.size).toBe(0);
  });
});
