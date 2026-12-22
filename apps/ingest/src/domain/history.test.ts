import { describe, expect, it } from "vitest";
import type { Candle } from "../providers/yahoo-history";
import { buildAssetHistory, computeStats, sampleEven, sliceDays } from "./history";

const DAY = 86_400;
const mk = (n: number, step = DAY, base = 10): Candle[] =>
  Array.from({ length: n }, (_, i) => ({
    t: 1_700_000_000 + i * step,
    c: base + i * 0.01,
    h: base + i * 0.01 + 0.1,
    l: base + i * 0.01 - 0.1,
    v: 1_000_000,
  }));

describe("histórico", () => {
  it("sliceDays usa o último candle como referência", () => {
    const c = mk(400);
    expect(sliceDays(c, 30)).toHaveLength(31);
    expect(sliceDays([], 30)).toEqual([]);
  });
  it("sampleEven mantém as pontas e respeita o limite", () => {
    const xs = Array.from({ length: 1000 }, (_, i) => i);
    const out = sampleEven(xs, 260);
    expect(out).toHaveLength(260);
    expect(out[0]).toBe(0);
    expect(out[259]).toBe(999);
    expect(sampleEven([1, 2, 3], 260)).toEqual([1, 2, 3]);
  });
  it("computeStats: 52 semanas pelas máximas e mínimas e volume em milhões", () => {
    const s = computeStats(mk(40));
    expect(s.high52).toBeCloseTo(10 + 39 * 0.01 + 0.1, 4);
    expect(s.low52).toBeCloseTo(9.9, 4);
    expect(s.volume).toBeGreaterThan(10);
    expect(s.volume).toBeLessThan(11);
    expect(computeStats(mk(5)).volume).toBeNull(); // poucos pregões com volume
  });
  it("buildAssetHistory gera os 5 intervalos com t e série do mesmo tamanho", () => {
    const { responses, stats } = buildAssetHistory("PETR4", {
      daily: mk(250),
      weekly: mk(260, 7 * DAY),
      monthly: mk(120, 30 * DAY),
    });
    expect(responses.map((r) => r.range)).toEqual(["1M", "6M", "1A", "5A", "MÁX"]);
    expect(responses.map((r) => r.interval)).toEqual(["1d", "1d", "1d", "1wk", "1mo"]);
    expect(
      responses.every(
        (r) => r.t.length === r.series.length && r.series.length >= 2 && r.series.length <= 260,
      ),
    ).toBe(true);
    expect(stats).not.toBeNull();
  });
  it("sem o diário só saem 5A e MÁX, e não há 52 semanas", () => {
    const { responses, stats } = buildAssetHistory("PETR4", {
      weekly: mk(100, 7 * DAY),
      monthly: mk(50, 30 * DAY),
    });
    expect(responses.map((r) => r.range)).toEqual(["5A", "MÁX"]);
    expect(stats).toBeNull();
  });
});
