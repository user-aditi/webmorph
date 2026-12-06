import { describe, expect, it } from "vitest";
import { asTitle, enrolmentQuestion, findEnrolled } from "../src/morph/enrolment";

const enrolled = [
  { code: "CS2101", title: "Data Structures and Algorithms" },
  { code: "CS2102", title: "Computer Organization and Architecture" },
];

describe("enrolment questions", () => {
  it.each([
    ["operating systems .. do i have this subject?", "operating systems"],
    ["do I have Operating Systems this sem?", "operating systems"],
    ["am i enrolled in DBMS", "dbms"],
    ["am I taking data structures", "data structures"],
    ["is computer networks one of my subjects", "computer networks"],
    ["have i registered for CS2101", "cs2101"],
    ["do i have a subject called compilers", "compilers"],
  ])("reads %j as a question about %j", (q, subject) => expect(enrolmentQuestion(q)).toBe(subject));

  it.each(["do i have class tomorrow", "do i have any backlogs", "do i have exams this week", "do i have enough attendance", "do i have to pay fees", "do i have lunch break today", "do i have anything due", "plan my week", "show my fees"])(
    "leaves %j to the normal pipeline", (q) => expect(enrolmentQuestion(q)).toBeNull());

  it("matches by code, title words or initials, and never guesses", () => {
    expect(findEnrolled("cs2101", enrolled)?.code).toBe("CS2101");
    expect(findEnrolled("data structures", enrolled)?.code).toBe("CS2101");
    expect(findEnrolled("coa", enrolled)?.code).toBe("CS2102");
    expect(findEnrolled("operating systems", enrolled)).toBeNull();
    expect(findEnrolled("computer", enrolled)?.code).toBe("CS2102");
    expect(findEnrolled("and", enrolled)).toBeNull();
  });

  it("names the subject the way the student typed it", () => {
    expect(asTitle("operating systems")).toBe("Operating Systems");
    expect(asTitle("dbms")).toBe("DBMS");
    expect(asTitle("os")).toBe("OS");
  });
});
