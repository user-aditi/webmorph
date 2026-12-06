import {describe,expect,it} from "vitest";
import {attendancePercent} from "../src/domain/percent";
describe("attendancePercent",()=>{
 it("rounds down so a shortfall is never shown as meeting the rule",()=>{
  expect(attendancePercent(74.96)).toBe("74.9%");expect(attendancePercent(74.96,0)).toBe("74%");
  expect(attendancePercent(62.5)).toBe("62.5%");expect(attendancePercent(75)).toBe("75.0%");expect(attendancePercent(100,0)).toBe("100%");
  expect(attendancePercent(null)).toBe("—");expect(attendancePercent(70.1)).toBe("70.1%");
 });
});
