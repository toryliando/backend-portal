import { describe, expect, it } from "vitest";
import app from "../index";
import type { SnapshotDb } from "../lib/snapshots";

type Row = { json: string; fresh_until: number; updated_at: number };

const fakeDb = (rows: Record<string, Row>): SnapshotDb => ({
  prepare: () => ({
    bind: (key: unknown) => ({ first: async <T>() => (rows[String(key)] ?? null) as T | null }),
  }),
});

const ASSET = JSON.stringify({ symbol: "PETR4", name: "Petrobras PN", indicators: {} });
const snap: Row = {
  json: ASSET,
  fresh_until: Date.now() + 3600_000,
  updated_at: 1_760_000_000_000,
};
const get = (path: string, env: object) => app.request(path, {}, env);

describe("GET /api/quotes/:ticker", () => {
  it("200: aceita minúsculas e devolve o snapshot cru", async () => {
    const res = await get("/api/quotes/petr4", { DB: fakeDb({ "asset:PETR4": snap }) });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(ASSET);
    expect(res.headers.get("etag")).toBe(`"${snap.updated_at}"`);
    expect(res.headers.get("x-data-stale")).toBe("false");
  });

  it("404 real: ticker fora do universo, índice e caracteres inválidos", async () => {
    const env = { DB: fakeDb({ "asset:PETR4": snap }) };
    for (const p of ["xyz1", "ibov", "pe%24tr"]) {
      const res = await get(`/api/quotes/${p}`, env);
      expect(res.status).toBe(404);
      expect(await res.json()).toEqual({ error: "not_found" });
    }
  });

  it("503: ticker conhecido sem snapshot ainda", async () => {
    const env = { DB: fakeDb({}) };
    expect((await get("/api/quotes/vale3", env)).status).toBe(503);
    expect((await get("/api/quotes/mxrf11", env)).status).toBe(503);
  });
});
