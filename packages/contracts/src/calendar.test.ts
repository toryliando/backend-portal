import { describe, expect, it } from "vitest";
import { calendarQuerySchema, economicEventSchema } from "./calendar";

const base = {
  id: "CN:cpi:2027-01-09",
  country: "CN",
  indicator: "CPI (Dez)",
  indicatorCode: "cpi",
  startsAt: null,
  date: "2027-01-09",
  time: null,
  frequency: "Mensal",
  impact: "Alto",
  note: "Inflação ao consumidor da China.",
  unit: "%",
  actual: null,
  forecast: null,
  previous: null,
  forecastSource: null,
  status: "scheduled",
  source: "Manual",
  refUrl: "https://www.stats.gov.cn/english/",
};

describe("contrato do calendário", () => {
  it("aceita evento da China sem valores numéricos", () => {
    expect(economicEventSchema.safeParse(base).success).toBe(true);
  });
  it("rejeita país fora da lista e data fora do formato", () => {
    expect(economicEventSchema.safeParse({ ...base, country: "XX" }).success).toBe(false);
    expect(economicEventSchema.safeParse({ ...base, date: "09/01/2027" }).success).toBe(false);
  });
  it("interpreta a query: país em maiúsculas, impacto sem acento e limite padrão", () => {
    const q = calendarQuerySchema.parse({ country: "br,us", impact: "alto,medio" });
    expect(q.country).toEqual(["BR", "US"]);
    expect(q.impact).toEqual(["Alto", "Médio"]);
    expect(q.limit).toBe(200);
    expect(calendarQuerySchema.parse({}).country).toBeUndefined();
  });
});
