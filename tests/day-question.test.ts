import { describe, expect, it } from "vitest";
import { classDayQuestion } from "../src/morph/day-question";

const saturday = "2026-12-05";

describe("weekday class questions", () => {
  it.each([
    ["any classes on monday", "2026-12-07", "Monday"],
    ["do i have class on friday?", "2026-12-11", "Friday"],
    ["what classes do I have on wednesday", "2026-12-09", "Wednesday"],
    ["timetable for tuesday", "2026-12-08", "Tuesday"],
    ["lectures on sat", "2026-12-05", "Saturday"],
    ["classes next saturday", "2026-12-12", "Saturday"],
    ["is there college on thurs", "2026-12-10", "Thursday"],
  ])("%j means %s", (q, date, name) => expect(classDayQuestion(q, saturday)).toMatchObject({ date, name }));

  it.each(["can I skip classes on monday", "attendance for monday classes", "exams on monday", "plan my week", "classes tomorrow", "what classes do i have today", "is monday a holiday", "monday"])(
    "leaves %j to other routes", (q) => expect(classDayQuestion(q, saturday)).toBeNull());
});
