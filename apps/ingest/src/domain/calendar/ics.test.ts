import { describe, expect, it } from "vitest";
import { parseIcs } from "./ics";

const ICS = [
  "BEGIN:VCALENDAR",
  "BEGIN:VEVENT",
  "UID:1",
  "SUMMARY:Consumer Price",
  "  Index",
  "DTSTART;TZID=US-Eastern:20261210T083000",
  "URL:https://www.bls.gov/cpi/",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "SUMMARY:Employment Situation",
  "DTSTART:20260702T123000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "SUMMARY:Real Earnings\\, Consumer",
  "DTSTART;VALUE=DATE:20261215",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

describe("parseIcs", () => {
  it("lê hora com fuso, hora em UTC e junta linhas dobradas", () => {
    const e = parseIcs(ICS);
    expect(e).toHaveLength(3);
    expect(e[0]).toMatchObject({
      summary: "Consumer Price Index",
      url: "https://www.bls.gov/cpi/",
      allDay: false,
    });
    expect(e[0]!.startUtc!.toISOString()).toBe("2026-12-10T13:30:00.000Z");
    expect(e[1]!.startUtc!.toISOString()).toBe("2026-07-02T12:30:00.000Z");
  });
  it("evento de dia inteiro não tem horário", () => {
    const e = parseIcs(ICS)[2]!;
    expect(e).toMatchObject({ allDay: true, startUtc: null, localDate: "2026-12-15" });
  });
  it("remove o escape de vírgula e ignora fuso desconhecido", () => {
    expect(parseIcs(ICS)[2]!.summary).toBe("Real Earnings, Consumer");
    const x = parseIcs(
      "BEGIN:VEVENT\r\nSUMMARY:X\r\nDTSTART;TZID=Mars/Olympus:20261210T083000\r\nEND:VEVENT",
    )[0]!;
    expect(x.startUtc).toBeNull();
    expect(x.localDate).toBe("2026-12-10");
  });
});
