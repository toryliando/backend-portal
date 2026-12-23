import { z } from "zod";

export const COUNTRY_CODES = ["BR", "US", "CN", "EU", "JP", "GB"] as const;
export type CountryCode = (typeof COUNTRY_CODES)[number];

export const COUNTRY_INFO: Record<
  CountryCode,
  { name: string; flag: string; region: "AMERICAS" | "ASIA" | "EUROPE" }
> = {
  BR: { name: "Brasil", flag: "🇧🇷", region: "AMERICAS" },
  US: { name: "EUA", flag: "🇺🇸", region: "AMERICAS" },
  CN: { name: "China", flag: "🇨🇳", region: "ASIA" },
  EU: { name: "Zona do Euro", flag: "🇪🇺", region: "EUROPE" },
  JP: { name: "Japão", flag: "🇯🇵", region: "ASIA" },
  GB: { name: "Reino Unido", flag: "🇬🇧", region: "EUROPE" },
};

// Mesmos rótulos que o frontend já usa em EconomicCalendarTable
export const IMPACTS = ["Alto", "Médio", "Baixo"] as const;
export type Impact = (typeof IMPACTS)[number];

export const economicEventSchema = z.object({
  id: z.string(), // estável: "<país>:<código>:<data>"
  country: z.enum(COUNTRY_CODES),
  indicator: z.string(), // nome exibido, ex.: "IPCA (Nov)"
  indicatorCode: z.string(), // slug estável, ex.: "ipca"
  startsAt: z.string().nullable(), // ISO 8601 em UTC; null se o horário for desconhecido
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), // data em Brasília (America/Sao_Paulo)
  time: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable(), // hora em Brasília; null se desconhecida
  frequency: z.string(), // "Mensal", "Trimestral", "Semanal", "45 dias"...
  impact: z.enum(IMPACTS),
  note: z.string().nullable(),
  unit: z.string().nullable(), // "%", "mil", "índice"...
  actual: z.number().nullable(), // realizado
  forecast: z.number().nullable(), // previsão
  previous: z.number().nullable(), // anterior
  forecastSource: z.string().nullable(), // ex.: "Focus/BCB"
  status: z.enum(["scheduled", "released"]),
  source: z.string(), // ex.: "IBGE", "BCB", "FRED", "Manual"
  refUrl: z.string().url().nullable(), // link de referência oficial
});
export type EconomicEvent = z.infer<typeof economicEventSchema>;
export const economicEventsSchema = z.array(economicEventSchema);

const tokens = (v: unknown) =>
  typeof v === "string"
    ? v
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    : v;
const IMPACT_ALIASES: Record<string, Impact> = {
  alto: "Alto",
  medio: "Médio",
  médio: "Médio",
  baixo: "Baixo",
};
const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// GET /api/calendar?country=BR,US,CN&impact=alto,medio&from=2026-12-23&to=2027-01-31&limit=200
export const calendarQuerySchema = z.object({
  country: z.preprocess(
    (v) => {
      const t = tokens(v);
      return Array.isArray(t) ? t.map((x) => String(x).toUpperCase()) : t;
    },
    z.array(z.enum(COUNTRY_CODES)).optional(),
  ),
  impact: z.preprocess(
    (v) => {
      const t = tokens(v);
      return Array.isArray(t) ? t.map((x) => IMPACT_ALIASES[String(x).toLowerCase()] ?? x) : t;
    },
    z.array(z.enum(IMPACTS)).optional(),
  ),
  from: dateStr.optional(),
  to: dateStr.optional(),
  limit: z.coerce.number().int().min(1).max(500).default(200),
});
export type CalendarQuery = z.infer<typeof calendarQuerySchema>;
