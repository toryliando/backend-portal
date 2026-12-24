import { zonedToUtc } from "./time";

export interface IcsEvent {
  uid: string | null;
  summary: string;
  startUtc: Date | null; // null quando é dia inteiro ou o fuso é desconhecido
  localDate: string | null; // "YYYY-MM-DD" como veio no arquivo
  allDay: boolean;
  url: string | null;
}

const TZ_ALIASES: Record<string, string> = {
  "US-Eastern": "America/New_York",
  "Eastern Standard Time": "America/New_York",
  "America/New_York": "America/New_York",
  UTC: "UTC",
};

const unfold = (text: string) =>
  text
    .replace(/\r\n/g, "\n")
    .replace(/\n[ \t]/g, "")
    .split("\n");
const unescapeText = (s: string) =>
  s.replace(/\\,/g, ",").replace(/\\;/g, ";").replace(/\\n/gi, " ").replace(/\\\\/g, "\\");

function parseStart(key: string, value: string, defaultTz: string | null) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?(Z)?$/.exec(value.trim());
  if (!m) return { utc: null, day: null, allDay: false };
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (!m[4]) return { utc: null, day: date, allDay: true };
  const time = `${m[4]}:${m[5]}`;
  if (m[7]) return { utc: new Date(`${date}T${time}:00Z`), day: date, allDay: false };
  const tzid = /TZID=([^;:]+)/.exec(key)?.[1];
  const tz = tzid ? (TZ_ALIASES[tzid] ?? null) : defaultTz;
  return { utc: tz ? zonedToUtc(date, time, tz) : null, day: date, allDay: false };
}

export function parseIcs(text: string, defaultTz: string | null = null): IcsEvent[] {
  const events: IcsEvent[] = [];
  let cur: Record<string, string> | null = null;
  for (const line of unfold(text)) {
    if (line === "BEGIN:VEVENT") {
      cur = {};
      continue;
    }
    if (line === "END:VEVENT") {
      if (cur) {
        const startKey = Object.keys(cur).find((k) => k === "DTSTART" || k.startsWith("DTSTART;"));
        const start = startKey
          ? parseStart(startKey, cur[startKey] ?? "", defaultTz)
          : { utc: null, day: null, allDay: false };
        const urlKey = Object.keys(cur).find((k) => k === "URL" || k.startsWith("URL;"));
        events.push({
          uid: cur["UID"] ?? null,
          summary: unescapeText(cur["SUMMARY"] ?? ""),
          startUtc: start.utc,
          localDate: start.day,
          allDay: start.allDay,
          url: urlKey ? (cur[urlKey] ?? null) : null,
        });
      }
      cur = null;
      continue;
    }
    if (!cur) continue;
    const i = line.indexOf(":");
    if (i > 0) cur[line.slice(0, i)] = line.slice(i + 1);
  }
  return events;
}
