import { describe, expect, it } from "vitest";
import { wilson, wilsonFromPercent } from "../src/morph/evaluation-stats";

describe("evaluation uncertainty", () => {
  it("gives the standard 95 % Wilson interval", () => {
    expect(wilson(104, 120)).toEqual({ low: 79, high: 92 }); // 86.7 %
    expect(wilson(88, 120)).toEqual({ low: 65, high: 80 }); // 73.3 %
  });
  it("stays within 0–100 at the extremes", () => {
    expect(wilson(0, 8)).toEqual({ low: 0, high: 32 });
    expect(wilson(8, 8)).toEqual({ low: 68, high: 100 });
  });
  it("refuses impossible input", () => {
    expect(wilson(1, 0)).toBeNull();
    expect(wilson(5, 4)).toBeNull();
    expect(wilsonFromPercent(null, 120)).toBeNull();
    expect(wilsonFromPercent(86.7, 120)).toEqual({ low: 79, high: 92 });
  });
});
