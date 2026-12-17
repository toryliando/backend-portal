import type { GroupId } from "../providers/types";

const pad = (n: number) => String(n).padStart(2, "0");
const iso = (d: Date) => d.toISOString().slice(0, 10);
const WEEKDAY: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

const FORMATTERS = new Map<string, Intl.DateTimeFormat>();
function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = FORMATTERS.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    FORMATTERS.set(timeZone, f);
  }
  return f;
}

export function zoned(date: Date, timeZone: string) {
  const parts = formatterFor(timeZone).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const year = Number(get("year"));
  const month = Number(get("month"));
  const day = Number(get("day"));
  return {
    year,
    month,
    day,
    ymd: `${year}-${pad(month)}-${pad(day)}`,
    weekday: WEEKDAY[get("weekday")] ?? 0,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

export function easter(year: number): Date {
  const a = year % 19,
    b = Math.floor(year / 100),
    c = year % 100;
  const d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4),
    k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);

// B3 fechada. Validar contra o calendário oficial da B3 antes de depender disto.
export function b3Holidays(year: number): Set<string> {
  const e = easter(year);
  const fixed = [
    "01-01",
    "04-21",
    "05-01",
    "09-07",
    "10-12",
    "11-02",
    "11-15",
    "11-20",
    "12-24",
    "12-25",
    "12-31",
  ];
  return new Set([
    ...fixed.map((md) => `${year}-${md}`),
    iso(addDays(e, -48)), // segunda de Carnaval
    iso(addDays(e, -47)), // terça de Carnaval
    iso(addDays(e, -2)), // Sexta-feira Santa
    iso(addDays(e, 60)), // Corpus Christi
  ]);
}

function nthWeekday(year: number, month: number, weekday: number, n: number): string {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
  return `${year}-${pad(month)}-${pad(day)}`;
}

function lastWeekday(year: number, month: number, weekday: number): string {
  const last = new Date(Date.UTC(year, month, 0));
  last.setUTCDate(last.getUTCDate() - ((last.getUTCDay() - weekday + 7) % 7));
  return iso(last);
}

// Sábado -> sexta anterior; domingo -> segunda seguinte (Ano Novo no sábado: sem folga extra).
function observed(year: number, month: number, day: number, newYear = false): string | null {
  const d = new Date(Date.UTC(year, month - 1, day));
  const wd = d.getUTCDay();
  if (wd === 6) {
    if (newYear) return null;
    d.setUTCDate(d.getUTCDate() - 1);
  } else if (wd === 0) {
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return iso(d);
}

// NYSE/Nasdaq (ignora pregões de meio período).
export function usHolidays(year: number): Set<string> {
  const e = easter(year);
  const list = [
    observed(year, 1, 1, true),
    nthWeekday(year, 1, 1, 3), // MLK
    nthWeekday(year, 2, 1, 3), // Presidents
    iso(addDays(e, -2)), // Good Friday
    lastWeekday(year, 5, 1), // Memorial
    observed(year, 6, 19), // Juneteenth
    observed(year, 7, 4),
    nthWeekday(year, 9, 1, 1), // Labor
    nthWeekday(year, 11, 4, 4), // Thanksgiving
    observed(year, 12, 25),
  ];
  return new Set(list.filter((x): x is string => x !== null));
}

// Janelas generosas (cobrem horário de verão dos EUA e fechamento de B3).
const B3_OPEN = 9 * 60 + 45;
const B3_CLOSE = 18 * 60 + 15;
const US_OPEN = 9 * 60 + 25;
const US_CLOSE = 16 * 60 + 15;

export function isGroupOpen(group: GroupId, now: Date): boolean {
  switch (group) {
    case "crypto":
      return true;
    case "rate":
      return false; // tratado por idade no job
    case "fx": {
      const d = now.getUTCDay(),
        h = now.getUTCHours();
      return !(d === 6 || (d === 5 && h >= 22) || (d === 0 && h < 22));
    }
    case "b3": {
      const z = zoned(now, "America/Sao_Paulo");
      if (z.weekday === 0 || z.weekday === 6) return false;
      if (b3Holidays(z.year).has(z.ymd)) return false;
      return z.minutes >= B3_OPEN && z.minutes <= B3_CLOSE;
    }
    case "us": {
      const z = zoned(now, "America/New_York");
      if (z.weekday === 0 || z.weekday === 6) return false;
      if (usHolidays(z.year).has(z.ymd)) return false;
      return z.minutes >= US_OPEN && z.minutes <= US_CLOSE;
    }
  }
}

// Próximo instante (passos de 5 min alinhados ao relógio) em que o grupo está aberto; null se não houver em 8 dias.
export function nextOpen(group: GroupId, from: Date): Date | null {
  const STEP = 5 * 60000;
  const end = from.getTime() + 8 * 86400000;
  for (let t = Math.ceil(from.getTime() / STEP) * STEP; t <= end; t += STEP) {
    const d = new Date(t);
    if (isGroupOpen(group, d)) return d;
  }
  return null;
}
