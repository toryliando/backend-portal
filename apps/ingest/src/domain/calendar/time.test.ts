import { describe, expect, it } from "vitest";
import { toBrasilia, zonedToUtc } from "./time";

describe("fusos", () => {
  it("Nova York no inverno (UTC-5)", () => {
    expect(zonedToUtc("2026-12-10", "08:30", "America/New_York").toISOString()).toBe(
      "2026-12-10T13:30:00.000Z",
    );
  });
  it("Nova York no verão (UTC-4)", () => {
    expect(zonedToUtc("2026-07-02", "08:30", "America/New_York").toISOString()).toBe(
      "2026-07-02T12:30:00.000Z",
    );
  });
  it("converte para Brasília, inclusive quando a data muda", () => {
    expect(toBrasilia(new Date("2026-12-10T13:30:00Z"))).toEqual({
      date: "2026-12-10",
      time: "10:30",
    });
    expect(toBrasilia(zonedToUtc("2026-12-21", "09:00", "Asia/Shanghai"))).toEqual({
      date: "2026-12-20",
      time: "22:00",
    });
  });
});
