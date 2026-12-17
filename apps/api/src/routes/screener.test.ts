import { describe, expect, it } from "vitest";
import app from "../index";
import type { SnapshotDb } from "../lib/snapshots";

type Row = { json: string; fresh_until: number; updated_at: number };

const fakeDb = (rows: Record<string, Row>): SnapshotDb => ({
  prepare: () => ({
    bind: (key: unknown) => ({ first: async <T>() => (rows[String(key)] ?? null) as T | null }),
  }),
});

const ROWS = [
  { symbol: "PETR4", cls: "acoes", sector: "Petróleo e Gás", price: 41.58 },
  { symbol: "VALE3", cls: "acoes", sector: "Mineração", price: 57.3 },
  { symbol: "HGLG11", cls: "fiis", sector: "FII - Logística", price: 162.3 },
];
const snap: Row = {
  json: JSON.stringify(ROWS),
  fresh_until: Date.now() + 3600_000,
  updated_at: 1_760_000_000_000,
};
const env = { DB: fakeDb({ "screener:all": snap }) };
const get = (path: string, e: object = env, init: RequestInit = {}) => app.request(path, init, e);
const symbols = async (res: Response) =>
  ((await res.json()) as { symbol: string }[]).map((r) => r.symbol);

describe("GET /api/quotes/screener", () => {
  it("sem filtro devolve tudo, com headers de frescor", async () => {
    const res = await get("/api/quotes/screener");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-data-stale")).toBe("false");
    expect(await symbols(res)).toEqual(["PETR4", "VALE3", "HGLG11"]);
  });

  it("filtra por cls e por setor (sem diferenciar maiúsculas)", async () => {
    expect(await symbols(await get("/api/quotes/screener?cls=fiis"))).toEqual(["HGLG11"]);
    const res = await get(
      `/api/quotes/screener?cls=acoes&sector=${encodeURIComponent("mineração")}`,
    );
    expect(await symbols(res)).toEqual(["VALE3"]);
  });

  it("cls inválido = 400", async () => {
    const res = await get("/api/quotes/screener?cls=xyz");
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "invalid_cls" });
  });

  it("classe sem dados = 503; filtro sem resultado = lista vazia (200)", async () => {
    expect((await get("/api/quotes/screener?cls=bdrs")).status).toBe(503);
    const empty = await get("/api/quotes/screener?cls=acoes&sector=nada");
    expect(empty.status).toBe(200);
    expect(await empty.json()).toEqual([]);
  });

  it("sem snapshot = 503", async () => {
    const res = await get("/api/quotes/screener", { DB: fakeDb({}) });
    expect(res.status).toBe(503);
    expect(res.headers.get("retry-after")).toBe("60");
  });

  it("o ETag inclui o filtro e o 304 funciona por consulta", async () => {
    const a = await get("/api/quotes/screener");
    const b = await get("/api/quotes/screener?cls=acoes");
    expect(a.headers.get("etag")).toBe(`"${snap.updated_at}"`);
    expect(b.headers.get("etag")).toBe(`"${snap.updated_at}:acoes"`);
    const c = await get(`/api/quotes/screener?cls=acoes&sector=${encodeURIComponent("mineração")}`);
    expect(c.headers.get("etag")).toBe(`"${snap.updated_at}:acoes:minera%C3%A7%C3%A3o"`);
    expect(c.headers.get("etag") ?? "").toMatch(/^[\x20-\x7e]+$/);
    const again = await get("/api/quotes/screener?cls=acoes", env, {
      headers: { "If-None-Match": b.headers.get("etag") ?? "" },
    });
    expect(again.status).toBe(304);
  });
});
