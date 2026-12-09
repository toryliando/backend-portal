import { describe, expect, it } from "vitest";
import { buildTargets } from "./targets";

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
});
