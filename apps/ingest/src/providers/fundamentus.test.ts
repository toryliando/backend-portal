import { describe, expect, it } from "vitest";
import { norm, parseFundamentusTable, parseNumberBR } from "./fundamentus";

describe("fundamentus: números e cabeçalhos", () => {
  it("parseNumberBR entende formato brasileiro, %, negativos e vazios", () => {
    expect(parseNumberBR("1.234,56")).toBe(1234.56);
    expect(parseNumberBR("6,87%")).toBe(6.87);
    expect(parseNumberBR("-1,75%")).toBe(-1.75);
    expect(parseNumberBR("504.698.000.000,00")).toBe(504698000000);
    expect(parseNumberBR("-")).toBeNull();
    expect(parseNumberBR("")).toBeNull();
    expect(parseNumberBR(undefined)).toBeNull();
    expect(parseNumberBR("abc")).toBeNull();
  });
  it("norm remove acentos, pontuação e caixa", () => {
    expect(norm("Mrg. Líq.")).toBe("mrgliq");
    expect(norm("Dív.Líq/ Patrim.")).toBe("divliqpatrim");
    expect(norm("Preço do m2")).toBe("precodom2");
    expect(norm("Liq.2meses")).toBe("liq2meses");
  });
  it("parseia a tabela HTML pelo cabeçalho normalizado", () => {
    const html = `<table><thead><tr><th>Papel</th><th>Cotação</th><th>Div.Yield</th></tr></thead>
      <tbody><tr><td><a href="detalhes.php?papel=PETR4">PETR4</a></td><td>38,92</td><td>12,40%</td></tr>
      <tr><td><span>VALE3</span></td><td>62,18</td><td>8,60%</td></tr></tbody></table>`;
    const rows = parseFundamentusTable(html);
    expect(rows.size).toBe(2);
    expect(rows.get("PETR4")).toEqual({ papel: "PETR4", cotacao: "38,92", divyield: "12,40%" });
    expect(parseNumberBR(rows.get("VALE3")?.divyield)).toBe(8.6);
  });
});
