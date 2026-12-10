import { describe, expect, it } from "vitest";
import { b3Holidays, easter, isGroupOpen, usHolidays } from "./market-hours";

const at = (iso: string) => new Date(iso);

describe("feriados calculados", () => {
  it("Páscoa 2026 = 5/abr", () => {
    expect(easter(2026).toISOString().slice(0, 10)).toBe("2026-04-05");
  });
  it("B3 2026: Carnaval, Sexta Santa, Corpus Christi, Consciência Negra", () => {
    const h = b3Holidays(2026);
    for (const d of ["2026-02-16", "2026-02-17", "2026-04-03", "2026-06-04", "2026-11-20"])
      expect(h.has(d)).toBe(true);
  });
  it("EUA 2026: Thanksgiving 26/nov, 4/jul observado em 3/jul, Juneteenth 19/jun", () => {
    const h = usHolidays(2026);
    for (const d of ["2026-11-26", "2026-07-03", "2026-06-19", "2026-12-25", "2026-04-03"])
      expect(h.has(d)).toBe(true);
    expect(h.has("2026-07-04")).toBe(false);
  });
});

describe("janelas", () => {
  it("b3: segunda 12h BRT aberta, 8h BRT fechada, sábado fechado", () => {
    expect(isGroupOpen("b3", at("2026-11-16T15:00:00Z"))).toBe(true);
    expect(isGroupOpen("b3", at("2026-11-16T11:00:00Z"))).toBe(false);
    expect(isGroupOpen("b3", at("2026-11-14T15:00:00Z"))).toBe(false);
  });
  it("b3: feriados fecham", () => {
    expect(isGroupOpen("b3", at("2026-04-03T15:00:00Z"))).toBe(false);
    expect(isGroupOpen("b3", at("2026-04-02T15:00:00Z"))).toBe(true);
    expect(isGroupOpen("b3", at("2026-11-20T15:00:00Z"))).toBe(false);
  });
  it("us: horário de inverno (EST) e de verão (EDT)", () => {
    expect(isGroupOpen("us", at("2026-11-16T14:30:00Z"))).toBe(true); // 09:30 EST
    expect(isGroupOpen("us", at("2026-11-16T14:00:00Z"))).toBe(false); // 09:00 EST
    expect(isGroupOpen("us", at("2026-07-06T13:30:00Z"))).toBe(true); // 09:30 EDT
    expect(isGroupOpen("us", at("2026-07-06T12:50:00Z"))).toBe(false); // 08:50 EDT
  });
  it("us: Thanksgiving e 3/jul fechados", () => {
    expect(isGroupOpen("us", at("2026-11-26T16:00:00Z"))).toBe(false);
    expect(isGroupOpen("us", at("2026-07-03T16:00:00Z"))).toBe(false);
    expect(isGroupOpen("us", at("2026-11-27T16:00:00Z"))).toBe(true);
  });
  it("fx e crypto", () => {
    expect(isGroupOpen("fx", at("2026-11-14T15:00:00Z"))).toBe(false); // sábado
    expect(isGroupOpen("fx", at("2026-11-18T15:00:00Z"))).toBe(true);
    expect(isGroupOpen("fx", at("2026-11-20T22:30:00Z"))).toBe(false); // sexta após 22h UTC
    expect(isGroupOpen("fx", at("2026-11-15T21:00:00Z"))).toBe(false); // domingo antes das 22h UTC
    expect(isGroupOpen("fx", at("2026-11-15T23:00:00Z"))).toBe(true);
    expect(isGroupOpen("crypto", at("2026-11-14T03:00:00Z"))).toBe(true);
  });
});
