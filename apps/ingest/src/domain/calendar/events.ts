import type { CountryCode, EconomicEvent, Impact } from "@portal/contracts";
import { toBrasilia, zonedToUtc } from "./time";

export interface EventInput {
  country: CountryCode;
  indicator: string;
  indicatorCode: string;
  localDate: string; // data no país de origem
  localTime?: string | null; // hora local; sem ela o evento fica sem horário
  tz?: string | null; // ex.: "America/New_York", "Asia/Shanghai"
  frequency: string;
  impact: Impact;
  note?: string | null;
  unit?: string | null;
  source: string;
  refUrl?: string | null;
  actual?: number | null;
  forecast?: number | null;
  previous?: number | null;
  forecastSource?: string | null;
}

// Monta o evento no formato do contrato: data e hora em Brasília, tudo que falta vira null
export function makeEvent(i: EventInput): EconomicEvent {
  let date = i.localDate;
  let time: string | null = null;
  let startsAt: string | null = null;
  if (i.localTime && i.tz) {
    const utc = zonedToUtc(i.localDate, i.localTime, i.tz);
    const b = toBrasilia(utc);
    date = b.date;
    time = b.time;
    startsAt = utc.toISOString();
  }
  const actual = i.actual ?? null;
  return {
    id: `${i.country}:${i.indicatorCode}:${i.localDate}`,
    country: i.country,
    indicator: i.indicator,
    indicatorCode: i.indicatorCode,
    startsAt,
    date,
    time,
    frequency: i.frequency,
    impact: i.impact,
    note: i.note ?? null,
    unit: i.unit ?? null,
    actual,
    forecast: i.forecast ?? null,
    previous: i.previous ?? null,
    forecastSource: i.forecastSource ?? null,
    status: actual != null ? "released" : "scheduled",
    source: i.source,
    refUrl: i.refUrl ?? null,
  };
}
