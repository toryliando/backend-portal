import { describe, expect, it } from "vitest";
import app from "../index";
import type { SnapshotDb } from "../lib/snapshots";

type Row = { json: string; fresh_until: number; updated_at: number };

function fakeDb(rows: Record<string, Row>): SnapshotDb {
  return {
    prepare: () => ({
      bind: (key: unknown) => ({ first: async <T>() => (rows[String(key)] ?? null) as T | null }),
    }),
  };
}

const TICKER = JSON.stringify([{ symbol: "IBOV", name: "Ibovespa", price: 128734, change: 0.84 }]);
const fresh: Row = {
  json: TICKER,
  fresh_until: Date.now() + 3600_000,
  updated_at: 1_760_000_000_000,
};
const get = (path: string, env: object, init: RequestInit = {}) => app.request(path, init, env);

describe("GET /api/quotes/ticker e /:marketKey", () => {
  it("200: corpo cru, headers de frescor e ETag", async () => {
    const res = await get("/api/quotes/ticker", { DB: fakeDb({ ticker: fresh }) });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(TICKER);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(res.headers.get("x-data-updated-at")).toBe(new Date(fresh.updated_at).toISOString());
    expect(res.headers.get("x-data-stale")).toBe("false");
    expect(res.headers.get("etag")).toBe(`"${fresh.updated_at}"`);
  });

  it("X-Data-Stale: true quando passou do prazo", async () => {
    const stale = { ...fresh, fresh_until: Date.now() - 1000 };
    const res = await get("/api/quotes/ticker", { DB: fakeDb({ ticker: stale }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("x-data-stale")).toBe("true");
  });

  it("304 com If-None-Match igual ao ETag", async () => {
    const res = await get(
      "/api/quotes/ticker",
      { DB: fakeDb({ ticker: fresh }) },
      {
        headers: { "If-None-Match": `"${fresh.updated_at}"` },
      },
    );
    expect(res.status).toBe(304);
  });

  it("503 sem snapshot ou sem banco (e nunca um array vazio)", async () => {
    const empty = await get("/api/quotes/ticker", { DB: fakeDb({}) });
    expect(empty.status).toBe(503);
    expect(empty.headers.get("retry-after")).toBe("60");
    expect((await empty.json()) as { error: string }).toEqual({ error: "data_unavailable" });
    const noDb = await app.request("/api/quotes/ticker");
    expect(noDb.status).toBe(503);
  });

  it("market keys válidas servem o snapshot; chave desconhecida = 404", async () => {
    const db = fakeDb({ "market:acoes": fresh });
    expect((await get("/api/quotes/acoes", { DB: db })).status).toBe(200);
    expect((await get("/api/quotes/fiis", { DB: db })).status).toBe(503);
    expect((await get("/api/quotes/xyz", { DB: db })).status).toBe(404);
  });

  it("CORS com curinga aceita subdomínios e rejeita domínios parecidos", async () => {
    const env = { ALLOWED_ORIGINS: "https://*.lovable.app,https://portaldosinvestimentos.com.br" };
    const origin = (o: string) => get("/api/quotes/ticker", env, { headers: { Origin: o } });
    expect(
      (await origin("https://abc-123.lovable.app")).headers.get("access-control-allow-origin"),
    ).toBe("https://abc-123.lovable.app");
    expect(
      (await origin("https://portaldosinvestimentos.com.br")).headers.get(
        "access-control-allow-origin",
      ),
    ).toBe("https://portaldosinvestimentos.com.br");
    for (const bad of [
      "https://lovable.app",
      "https://x.lovable.app.evil.com",
      "http://abc.lovable.app",
    ]) {
      expect((await origin(bad)).headers.get("access-control-allow-origin")).toBeNull();
    }
  });
});
