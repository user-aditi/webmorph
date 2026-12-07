import { describe, expect, it } from "vitest";
import { calendarFile } from "../src/morph/ics";

describe("deadlines as an .ics file (D3)", () => {
  const file = calendarFile({
    exams: [{ code: "CS2101", title: "Data Structures, Part 1", offeringId: "o1", date: "2026-12-10", days: 4 }],
    assignments: [{ id: "a1", code: "CS2102", title: "Proof set 3; induction", offeringId: "o2", due: "2026-12-31", overdue: false }],
    fees: { balancePaise: 4500000, nextDue: "2026-12-15", overdue: false, term: "Odd 2026" },
  }, new Date("2026-12-06T10:00:00Z"));
  it("has one all-day event per exam, deadline and fee due date, with escaped text", () => {
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(3);
    expect(file).toContain("DTSTART;VALUE=DATE:20261210\r\nDTEND;VALUE=DATE:20261211");
    expect(file).toContain("DTEND;VALUE=DATE:20270101"); // a 31 December deadline ends on 1 January
    expect(file).toContain("SUMMARY:CS2101 exam · Data Structures\\, Part 1");
    expect(file).toContain("SUMMARY:Due: Proof set 3\\; induction (CS2102)");
    expect(file).toContain("DTSTAMP:20261206T100000Z");
  });
  it("is valid line-wise: CRLF endings and no line over 75 octets", () => {
    expect(file.startsWith("BEGIN:VCALENDAR\r\n") && file.endsWith("END:VCALENDAR\r\n")).toBe(true);
    for (const line of file.split("\r\n")) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
  });
});
