import { describe, expect, it } from "vitest";
import { economicEventSchema } from "@portal/contracts";
import { makeEvent } from "./events";
import { generateLprEvents, lprDate } from "./lpr";

describe("LPR e construtor de evento", () => {
  it("adia o fim de semana para a segunda", () => {
    expect(lprDate(2026, 11)).toBe("2026-11-20"); // sexta
    expect(lprDate(2026, 12)).toBe("2026-12-21"); // domingo
    expect(lprDate(2027, 2)).toBe("2027-02-22"); // sábado
  });
  it("gera eventos válidos, em horário de Brasília, sem valores", () => {
    const [a, b] = generateLprEvents("2026-12", 2);
    expect(a).toMatchObject({
      id: "CN:lpr:2026-12-21",
      startsAt: "2026-12-21T01:00:00.000Z",
      date: "2026-12-20",
      time: "22:00",
    });
    expect(b!.id).toBe("CN:lpr:2027-01-20");
    expect(a).toMatchObject({ actual: null, forecast: null, previous: null, status: "scheduled" });
    expect(economicEventSchema.safeParse(a).success).toBe(true);
  });
  it("sem horário fica sem startsAt e, com realizado, vira released", () => {
    const e = makeEvent({
      country: "US",
      indicator: "PIB (3T)",
      indicatorCode: "gdp",
      localDate: "2026-12-23",
      frequency: "Trimestral",
      impact: "Alto",
      source: "Manual",
      actual: 4.3,
    });
    expect(e).toMatchObject({ time: null, startsAt: null, date: "2026-12-23", status: "released" });
  });
});
