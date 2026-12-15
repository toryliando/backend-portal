import type { Context } from "hono";
import { HEADER_STALE, HEADER_UPDATED_AT } from "@portal/contracts";
import type { Bindings } from "../types";
import { readSnapshot, type SnapshotRecord } from "./snapshots";

export type Ctx = Context<{ Bindings: Bindings }>;

// 503 (não "[]"): o frontend usa o fallback fixo.
export function unavailable(c: Ctx): Response {
  c.header("Retry-After", "60");
  c.header("Cache-Control", "no-store");
  return c.json({ error: "data_unavailable" }, 503);
}

// Define cache/frescor e devolve 304 se o cliente já tem a versão atual. "variant" entra no ETag
// (filtros diferentes = ETags diferentes).
export function conditional(c: Ctx, rec: SnapshotRecord, variant = ""): Response | null {
  const etag = `"${rec.updated_at}${variant ? `:${variant}` : ""}"`;
  c.header("ETag", etag);
  c.header("Cache-Control", "public, max-age=30, stale-while-revalidate=120");
  c.header(HEADER_UPDATED_AT, new Date(rec.updated_at).toISOString());
  c.header(HEADER_STALE, String(Date.now() > rec.fresh_until));
  return c.req.header("If-None-Match") === etag ? c.body(null, 304) : null;
}

export async function serveSnapshot(c: Ctx, key: string): Promise<Response> {
  const rec = await readSnapshot(c.env?.DB, key);
  if (!rec) return unavailable(c);
  const notModified = conditional(c, rec);
  if (notModified) return notModified;
  return c.body(rec.json, 200, { "Content-Type": "application/json; charset=UTF-8" });
}
