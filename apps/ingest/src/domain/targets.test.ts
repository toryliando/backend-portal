import { describe, expect, it } from "vitest";
import { buildTargets } from "./targets";
import { UNIVERSE } from "@portal/contracts";

describe("alvos", () => {
  const targets = buildTargets();
  it("47 ativos + 10 instrumentos, símbolos únicos", () => {
    expect(targets).toHaveLength(57);
    expect(new Set(targets.map((t) => t.symbol)).size).toBe(57);
  });
  it("todo provedor da cadeia tem ID no alvo", () => {
    for (const t of targets) {
      for (const p of t.chain) expect(t.ids[p], `${t.symbol}/${p}`).toBeTruthy();
    }
  });
  it("FIIs não usam brapi; IFIX/SMLL/IDIV atualizam a cada 150 min", () => {
    const fiis = new Set(UNIVERSE.filter((a) => a.cls === "fiis").map((a) => a.symbol));
    for (const t of targets.filter((t) => fiis.has(t.symbol)))
      expect(t.chain).not.toContain("brapi");
    for (const s of ["IFIX", "SMLL", "IDIV"])
      expect(targets.find((t) => t.symbol === s)?.refreshMinutes).toBe(150);
  });
});
