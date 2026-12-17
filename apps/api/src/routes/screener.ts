import { isAssetClass, snapshotKey, type ScreenerRow } from "@portal/contracts";
import { conditional, unavailable, type Ctx } from "../lib/serve";
import { readSnapshot } from "../lib/snapshots";

export async function screenerHandler(c: Ctx): Promise<Response> {
  const cls = c.req.query("cls") ?? "";
  const sector = (c.req.query("sector") ?? "").trim();
  if (cls && !isAssetClass(cls)) return c.json({ error: "invalid_cls" }, 400);

  const rec = await readSnapshot(c.env?.DB, snapshotKey.screener);
  if (!rec) return unavailable(c);

  let rows: ScreenerRow[];
  try {
    rows = JSON.parse(rec.json) as ScreenerRow[];
  } catch {
    return unavailable(c);
  }

  if (cls) {
    rows = rows.filter((r) => r.cls === cls);
    if (rows.length === 0) return unavailable(c); // classe ainda sem fundamentos: o frontend usa o fallback
  }
  if (sector) {
    const s = sector.toLowerCase();
    rows = rows.filter((r) => r.sector.toLowerCase() === s); // filtro sem resultado = lista vazia (200)
  }

  // o ETag precisa ser ASCII: o setor (com acento) entra codificado
  const variant = [cls, encodeURIComponent(sector.toLowerCase())].filter(Boolean).join(":");
  const notModified = conditional(c, rec, variant);
  if (notModified) return notModified;
  return c.json(rows);
}
