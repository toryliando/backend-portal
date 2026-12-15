import { UNIVERSE, snapshotKey } from "@portal/contracts";
import { serveSnapshot, type Ctx } from "../lib/serve";

const KNOWN = new Set(UNIVERSE.map((a) => a.symbol));

export async function assetHandler(c: Ctx): Promise<Response> {
  const raw = c.req.param("ticker") ?? "";
  if (!/^[A-Za-z0-9]{1,12}$/.test(raw)) return c.json({ error: "not_found" }, 404);
  const symbol = raw.toUpperCase();
  if (!KNOWN.has(symbol)) return c.json({ error: "not_found" }, 404); // ticker desconhecido: 404 real
  return serveSnapshot(c, snapshotKey.asset(symbol)); // conhecido sem snapshot ainda: 503
}
