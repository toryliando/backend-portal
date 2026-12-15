import { describe, expect, it } from "vitest";
import { freshUntil } from "./freshness";

const MIN = 60000;

describe("freshUntil", () => {
  it("mercado aberto: próxima rodada (30 min) + 150 min de tolerância", () => {
    const now = new Date("2026-11-16T15:00:00Z");
    expect(freshUntil(["b3"], now)).toBe(now.getTime() + 180 * MIN);
  });
  it("fim de semana: conta a partir da abertura de segunda (09:45 BRT = 12:45Z)", () => {
    expect(freshUntil(["b3"], new Date("2026-11-14T15:00:00Z"))).toBe(
      Date.UTC(2026, 10, 16, 12, 45) + 150 * MIN,
    );
  });
  it("última rodada do dia (18:10 BRT) não vira 'atrasado' à noite", () => {
    expect(freshUntil(["b3"], new Date("2026-11-16T21:10:00Z"))).toBe(
      Date.UTC(2026, 10, 17, 12, 45) + 150 * MIN,
    );
  });
  it("cripto 24/7 sempre conta 30 + 150 min", () => {
    const now = new Date("2026-11-14T03:00:00Z");
    expect(freshUntil(["crypto"], now)).toBe(now.getTime() + 180 * MIN);
  });
});
