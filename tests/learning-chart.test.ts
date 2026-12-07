import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { chartScenarios, frame, linePath, scales, type Adaptation } from "../src/morph/learning-chart";

const a = JSON.parse(fs.readFileSync("fixtures/evaluation/results/adaptation.json", "utf8")) as Adaptation;

describe("learning chart (document 32 A3)", () => {
  it("draws both scenarios from the results file, shipped setting last", () => {
    const sc = chartScenarios(a);
    expect(sc.map((s) => s.name)).toEqual(Object.keys(a.scenarios));
    for (const s of sc) expect(s.curves.map((c) => c.label)).toEqual(["no learning", "learning, no fading", "learning, fading (shipped)"]);
  });
  it("one point per session, position 1 nearer the top", () => {
    const d = linePath(a.scenarios["steady habit"]["learning, fading (shipped)"].curve);
    expect(d.match(/[ML]/g)).toHaveLength(a.sessions);
    const { y } = scales(frame, a.sessions);
    expect(y(2.5)).toBeLessThan(y(3));
  });
  it("the shipped line ends higher than no learning", () => {
    const steady = a.scenarios["steady habit"];
    expect(steady["learning, fading (shipped)"].curve.at(-1)!).toBeLessThan(steady["no learning"].curve.at(-1)!);
  });
});
