import { describe, expect, it } from "vitest";
import app from "../index";
import type { SnapshotDb } from "../lib/snapshots";

type Row = { json: string; fresh_until: number; updated_at: number };

const fakeDb = (rows: Record<string, Row>): SnapshotDb => ({
  prepare: () => ({
    bind: (key: unknown) => ({ first: async <T>() => (rows[String(key)] ?? null) as T | null }),
  }),
});

const BODY = JSON.stringify({
  symbol: "PETR4",
  range: "1M",
  interval: "1d",
  t: [1, 2],
  series: [10, 11],
});
const snap: Row = { json: BODY, fresh_until: Date.now() + 3600_000, updated_at: 1_760_000_000_000 };
const env = { DB: fakeDb({ "history:PETR4:1m": snap }) };
const get = (path: string, e: object = env) => app.request(path, {}, e);

describe("GET /api/quotes/:ticker/history", () => {
  it("200: padrão 1M, aceita ticker em minúsculas e range explícito", async () => {
    for (const p of [
      "/api/quotes/petr4/history",
      "/api/quotes/PETR4/history?range=1m",
      "/api/quotes/petr4/history?range=1M",
    ]) {
      const res = await get(p);
      expect(res.status).toBe(200);
      expect(await res.text()).toBe(BODY);
      expect(res.headers.get("x-data-stale")).toBe("false");
    }
  });
  it("503: ativo conhecido sem esse intervalo ainda", async () => {
    expect((await get("/api/quotes/petr4/history?range=max")).status).toBe(503);
  });
  it("400: intervalo inválido (inclui 1D e 5D, ainda sem dados)", async () => {
    for (const r of ["zzz", "1d", "5d"]) {
      const res = await get(`/api/quotes/petr4/history?range=${r}`);
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "invalid_range" });
    }
  });
  it("404: ticker fora do universo ou inválido", async () => {
    expect((await get("/api/quotes/xyz1/history")).status).toBe(404);
    expect((await get("/api/quotes/pe%24tr/history")).status).toBe(404);
  });
});
