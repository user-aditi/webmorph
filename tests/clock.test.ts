import { afterEach, describe, expect, it, vi } from "vitest";
import { academicNow, academicToday, demoDate } from "../src/services/clock";

afterEach(() => vi.unstubAllEnvs());

describe("academic clock", () => {
  it("is the real date in India when no demo date is set", () => {
    vi.stubEnv("DEMO_DATE", "");
    const real = new Date("2027-03-10T20:00:00Z"); // 01:30 on 11 March in India
    expect(academicNow(real)).toEqual(real);
    expect(academicToday(real)).toBe("2027-03-11");
  });

  it("moves to the demo date by whole days and keeps the time of day", () => {
    vi.stubEnv("DEMO_DATE", "2026-12-03");
    const real = new Date("2027-03-10T05:15:00Z"); // 10:45 in India
    const now = academicNow(real);
    expect(academicToday(real)).toBe("2026-12-03");
    expect(now.toISOString()).toBe("2026-12-03T05:15:00.000Z");
    // Late evening in India stays on the demo date, not the next UTC day.
    expect(academicToday(new Date("2027-03-10T20:00:00Z"))).toBe("2026-12-03");
  });

  it("ignores a malformed demo date", () => {
    for (const v of ["3 Dec 2026", "2026-13-40", "2026-12-3"]) { vi.stubEnv("DEMO_DATE", v); expect(demoDate()).toBeNull(); }
  });
});
