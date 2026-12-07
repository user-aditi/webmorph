/**
 * Geometry for the learning chart on the evaluation page (document 32 A3): the wanted step's average position per
 * session, from the simulated-student run in fixtures/evaluation/results/adaptation.json. Pure, so it is tested
 * without a page. Position 1 is drawn at the top: a line that rises is the wanted step moving up the view.
 */
export type Curve = { label: string; curve: number[]; studentsImproved: number; wantedInTopTwo: number };
export type ChartFrame = { width: number; height: number; pad: { left: number; right: number; top: number; bottom: number }; best: number; worst: number };

export const frame: ChartFrame = { width: 480, height: 220, pad: { left: 34, right: 12, top: 12, bottom: 28 }, best: 2, worst: 3.2 };

export function scales(f: ChartFrame, sessions: number) {
  const x = (session: number) => f.pad.left + ((session - 1) / Math.max(1, sessions - 1)) * (f.width - f.pad.left - f.pad.right);
  const y = (position: number) => f.pad.top + ((position - f.best) / (f.worst - f.best)) * (f.height - f.pad.top - f.pad.bottom);
  return { x, y };
}

/** An SVG path through the curve, one point per session. */
export function linePath(curve: number[], f: ChartFrame = frame): string {
  const { x, y } = scales(f, curve.length);
  return curve.map((v, i) => `${i ? "L" : "M"}${x(i + 1).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
}

/** The variants shown, in drawing order, with the shipped one last so it sits on top. */
export const shownVariants = ["no learning", "learning, no fading", "learning, fading (shipped)"] as const;

export type Adaptation = { ranAt: string; simulated: boolean; students: number; sessions: number; switchAt: number;
  scenarios: Record<string, Record<string, { curve: number[]; studentsImproved: number; wantedInTopTwo: number }>> };

export function chartScenarios(a: Adaptation) {
  return Object.entries(a.scenarios).map(([name, variants]) => ({
    name,
    curves: shownVariants.filter((v) => variants[v]).map((v): Curve => ({ label: v, ...variants[v] })),
  }));
}
