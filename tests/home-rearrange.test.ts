import { describe, expect, it } from "vitest";
import { homeCardsFor, homeOrder } from "../src/morph/home-rearrange";
import { detect } from "../src/morph/detect";
import { displayFromCookie, displayToCookie } from "../src/morph/display";

describe("Home rearranging while typing (C2)", () => {
  it("puts the cards the composed request needs first, in the composed order", () => {
    expect(homeOrder(detect("how much fee is pending").slots)).toEqual(["fees"]);
    expect(homeOrder(detect("can I skip tomorrow").slots)[0]).toBe("attendance");
    expect(homeOrder(detect("prepare me for my exams").slots)[0]).toBe("exam");
    const week = homeOrder(detect("plan my week").slots);
    expect(week).toEqual(expect.arrayContaining(["today", "tasks", "calendar"]));
    expect(week).not.toContain("fees");
  });
  it("bare page names and their typos rearrange Home too, though Enter still opens the page (W-105)", () => {
    expect(homeCardsFor("fees")?.[0]).toBe("fees");
    expect(homeCardsFor("attendance")?.[0]).toBe("attendance");
    expect(homeCardsFor("attendnace")?.[0]).toBe("attendance");
    expect(homeCardsFor("my cgpa")?.[0]).toBe("cgpa");
    expect(homeCardsFor("exams")?.[0]).toBe("exam");
    expect(homeCardsFor("tasks")).toEqual(["tasks"]);
    expect(homeCardsFor("calendar")).toEqual(["calendar"]);
    expect(homeCardsFor("profile")).toBeNull(); // no Home card shows it
    expect(homeCardsFor("f")).toBeNull();
  });
  it("the setting is remembered only when on, so older cookies and account copies read the same", () => {
    expect(displayFromCookie("large")).toEqual({ large: true, contrast: false, calm: false });
    expect(displayFromCookie(displayToCookie({ large: false, contrast: false, calm: false, rearrange: true }))).toEqual({ large: false, contrast: false, calm: false, rearrange: true });
  });
});
