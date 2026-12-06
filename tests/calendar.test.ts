import { describe,expect,it } from "vitest";
import fixture from "../fixtures/synthetic/catalog.json";
import { catalogSchema } from "../src/contracts/catalog";
import { calendarEvents,dateInZone,filterEvents,shiftDate,weekRange } from "../src/domain/calendar";
const catalog = catalogSchema.parse(fixture);
const task = { id:"private-task",title:catalog.courses[0].title,dueDate:"2027-01-11",status:"pending" as const };
describe("calendar and preparation semantics",() => {
  it("uses the academic timezone for timed exams and preserves all-day deadlines",() => {
    expect(dateInZone("2027-01-11T20:00:00Z","Asia/Kolkata")).toBe("2027-01-12");
    expect(dateInZone("2027-01-11T20:00:00Z","America/Los_Angeles")).toBe("2027-01-11");
    expect(calendarEvents(catalog,[task]).find((event) => event.kind === "task")?.date).toBe("2027-01-11");
  });
  it("deduplicates references by identity, never by matching titles",() => {
    const events = calendarEvents(catalog,[task,task,{...task,id:"second"}]);
    expect(events.filter((event) => event.kind === "task")).toHaveLength(2);
    expect(events.filter((event) => event.kind === "exam")).toHaveLength(3);
  });
  it("filters dates inclusively and hides completed tasks by default",() => {
    const events = calendarEvents(catalog,[task,{...task,id:"done",status:"completed"}]);
    const filters = {from:"2027-01-11",to:"2027-01-12",kind:"all",completed:false};
    expect(filterEvents(events,filters)).toHaveLength(2);
    expect(filterEvents(events,{...filters,completed:true})).toHaveLength(3);
    expect(filterEvents(events,{...filters,kind:"task"})).toHaveLength(1);
  });
  it("does not invent dates for undated tasks or absent academic data",() => {
    expect(calendarEvents(null,[{...task,dueDate:null}])).toEqual([]);
    expect(calendarEvents(null,[task])).toHaveLength(1);
  });
  it("handles week and preparation boundaries across months and years",() => {
    expect(weekRange("2027-01-03")).toEqual({from:"2026-12-28",to:"2027-01-03"});
    expect(shiftDate("2027-01-01",-1)).toBe("2026-12-31");
    expect(shiftDate("2028-03-01",-1)).toBe("2028-02-29");
  });
});
