import { describe, expect, it } from "vitest";
import { parseBcb } from "../providers/bcb";
import { parseBrapi } from "../providers/brapi";
import { parseCoinGecko } from "../providers/coingecko";
import { parseFinnhub } from "../providers/finnhub";
import { parseHgBrasil } from "../providers/hgbrasil";
import { ProviderError } from "../providers/types";
import { downsample, parseYahooChart } from "../providers/yahoo";

const BRT = -10800;
const t = (iso: string) => Math.floor(Date.parse(iso) / 1000);

describe("yahoo", () => {
  it("calcula variação contra o fechamento do dia anterior", () => {
    const body = JSON.stringify({
      chart: {
        result: [
          {
            meta: { regularMarketPrice: 11, gmtoffset: BRT, chartPreviousClose: 9 },
            timestamp: [
              t("2026-11-13T17:00:00Z"),
              t("2026-11-13T20:00:00Z"),
              t("2026-11-16T13:00:00Z"),
              t("2026-11-16T17:00:00Z"),
            ],
            indicators: { quote: [{ close: [10, 10.5, 10.8, 11] }] },
          },
        ],
      },
    });
    const q = parseYahooChart(body);
    expect(q.price).toBe(11);
    expect(q.change).toBeCloseTo((11 / 10.5 - 1) * 100, 4);
    expect(q.spark).toEqual([10, 10.5, 10.8, 11]);
    expect(q.asOf).toBe(t("2026-11-16T17:00:00Z") * 1000);
  });
  it("sem resultado = not_found; sem dia anterior = parse", () => {
    expect(() => parseYahooChart(JSON.stringify({ chart: { result: null } }))).toThrow(
      ProviderError,
    );
    const one = JSON.stringify({
      chart: {
        result: [
          {
            meta: { regularMarketPrice: 5, gmtoffset: 0 },
            timestamp: [1000, 1100],
            indicators: { quote: [{ close: [5, 5] }] },
          },
        ],
      },
    });
    expect(() => parseYahooChart(one)).toThrow(/fechamento anterior/);
  });
  it("downsample mantém extremos e tamanho", () => {
    const xs = Array.from({ length: 100 }, (_, i) => i);
    const d = downsample(xs, 20);
    expect(d).toHaveLength(20);
    expect([d[0], d[19]]).toEqual([0, 99]);
  });
});

describe("outros provedores (fixtures escritas à mão: troque por respostas reais)", () => {
  it("brapi", () => {
    const q = parseBrapi(
      JSON.stringify({
        results: [
          {
            regularMarketPrice: 38.92,
            regularMarketChangePercent: 4.21,
            regularMarketTime: "2026-11-16T17:00:00.000Z",
          },
        ],
      }),
    );
    expect(q).toMatchObject({
      price: 38.92,
      change: 4.21,
      asOf: Date.parse("2026-11-16T17:00:00.000Z"),
    });
    expect(() => parseBrapi(JSON.stringify({ results: [] }))).toThrow(/sem resultado/);
  });
  it("hgbrasil (formato assumido)", () => {
    const q = parseHgBrasil(
      JSON.stringify({
        results: [{ ticker: "B3:PETR4", quote: { value: 38.9, change_percent: 1.2 } }],
      }),
    );
    expect(q).toMatchObject({ price: 38.9, change: 1.2 });
  });
  it("coingecko", () => {
    const q = parseCoinGecko(
      JSON.stringify({ bitcoin: { usd: 68420, usd_24h_change: 2.17 } }),
      "bitcoin",
    );
    expect(q).toMatchObject({ price: 68420, change: 2.17 });
    expect(() => parseCoinGecko("{}", "bitcoin")).toThrow(/sem moeda/);
  });
  it("bcb", () => {
    const q = parseBcb(
      JSON.stringify([
        { data: "05/11/2026", valor: "10.75" },
        { data: "06/11/2026", valor: "10.75" },
      ]),
    );
    expect(q).toMatchObject({ price: 10.75, change: 0, asOf: Date.UTC(2026, 10, 6) });
  });
  it("finnhub: zeros = símbolo desconhecido", () => {
    expect(parseFinnhub(JSON.stringify({ c: 228.4, dp: 1.18, t: 1763300000 })).price).toBe(228.4);
    expect(() => parseFinnhub(JSON.stringify({ c: 0, dp: 0, t: 0 }))).toThrow(/desconhecido/);
  });
});
