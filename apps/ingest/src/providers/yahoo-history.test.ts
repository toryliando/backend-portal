import { describe, expect, it } from "vitest";
import { parseYahooHistory } from "./yahoo-history";

const body = (q: object, ts = [100, 200, 300]) =>
  JSON.stringify({ chart: { result: [{ timestamp: ts, indicators: { quote: [q] } }] } });

describe("parseYahooHistory", () => {
  it("descarta pontos sem fechamento e mantém h, l e v", () => {
    const out = parseYahooHistory(
      body({
        close: [10, null, 12],
        high: [11, null, 13],
        low: [9, null, 11.5],
        volume: [1000, null, 2000],
      }),
    );
    expect(out).toEqual([
      { t: 100, c: 10, h: 11, l: 9, v: 1000 },
      { t: 300, c: 12, h: 13, l: 11.5, v: 2000 },
    ]);
  });
  it("sem resultado ou JSON inválido lança erro tipado", () => {
    expect(() => parseYahooHistory(JSON.stringify({ chart: { result: null } }))).toThrow();
    expect(() => parseYahooHistory("<html>")).toThrow();
  });
  it("série toda nula é erro, não lista vazia", () => {
    expect(() => parseYahooHistory(body({ close: [null, null, null] }))).toThrow();
  });
});
