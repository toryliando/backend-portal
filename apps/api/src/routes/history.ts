import { UNIVERSE, historyKey, parseRangeParam, type HistoryRange } from "@portal/contracts";
import { serveSnapshot, type Ctx } from "../lib/serve";

const KNOWN = new Set(UNIVERSE.map((a) => a.symbol));

export async function historyHandler(c: Ctx): Promise<Response> {
  const raw = c.req.param("ticker") ?? "";
  if (!/^[A-Za-z0-9]{1,12}$/.test(raw)) return c.json({ error: "not_found" }, 404);
  const symbol = raw.toUpperCase();
  if (!KNOWN.has(symbol)) return c.json({ error: "not_found" }, 404);
  const rangeRaw = c.req.query("range");
  const range: HistoryRange | null = rangeRaw === undefined ? "1M" : parseRangeParam(rangeRaw);
  if (!range) return c.json({ error: "invalid_range" }, 400);
  return serveSnapshot(c, historyKey(symbol, range)); // conhecido sem snapshot ainda: 503
}
