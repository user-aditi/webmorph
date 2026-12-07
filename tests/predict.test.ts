import { describe, expect, it } from "vitest";
import { attentionFor, predict, predictContext, type PredictContext } from "../src/morph/predict";
import { detect } from "../src/morph/detect";

const calm: PredictContext = { lowAttendance: null, tomorrowLow: false, exam: null, overdueAssignments: 0, fees: { overdue: false, dueInDays: null }, overdueTasks: 0, classesToday: 0 };
const noHistory = { frequent: [], recent: [] };
const midweek = { hour: 14, weekday: 3 };

describe("predicted suggestions", () => {
  it("leads with an exam within a week, then low attendance, overdue work and fees, each with its reason", () => {
    const p = predict({ ...calm, exam: { code: "CS2101", days: 3 }, lowAttendance: { code: "CS2102", percent: 63.2 }, overdueAssignments: 2, fees: { overdue: true, dueInDays: -2 } }, noHistory, midweek);
    expect(p.map((x) => [x.q, x.reason])).toEqual([
      ["Prepare me for my CS2101 exam", "CS2101 exam in 3 days"],
      ["How do I recover my attendance in CS2102?", "CS2102 is at 63.2%, below 75%"],
      ["Which assignment is due first?", "2 assignments overdue"],
      ["How much fee is pending?", "A fee payment is overdue"],
    ]);
  });

  it("asks about skipping when the weak subject has a class tomorrow", () => {
    expect(predict({ ...calm, lowAttendance: { code: "BA2102", percent: 68.6 }, tomorrowLow: true }, noHistory, midweek)[0])
      .toMatchObject({ q: "Can I skip tomorrow?", reason: "BA2102 is at 68.6% and has a class tomorrow" });
  });

  it("follows the time of day and the week", () => {
    expect(predict({ ...calm, classesToday: 3 }, noHistory, { hour: 8, weekday: 3 })[0]).toMatchObject({ q: "Plan my day", reason: "Morning, 3 classes today" });
    expect(predict(calm, noHistory, { hour: 20, weekday: 3 })[0]).toMatchObject({ q: "What are my classes tomorrow?" });
    expect(predict(calm, noHistory, { hour: 14, weekday: 1 })[0]).toMatchObject({ q: "Plan my week", reason: "Start of the week" });
  });

  it("learns from how often an objective is asked for", () => {
    const history = { frequent: [{ intent: "placement" as const, count: 5 }, { intent: "fees" as const, count: 3 }], recent: [{ q: "am I eligible for Nivara Labs", intent: "placement" as const }] };
    const p = predict({ ...calm, fees: { overdue: false, dueInDays: 10 } }, history, midweek);
    expect(p[0]).toMatchObject({ q: "How much fee is pending?", reason: "Fees due in 10 days · you asked 3 times" });
    expect(p[1]).toMatchObject({ q: "am I eligible for Nivara Labs", reason: "You ask this often (5 times)" });
  });

  it("gives one suggestion per objective and falls back to starting points", () => {
    const p = predict(calm, noHistory, midweek);
    expect(p.map((x) => x.reason)).toEqual(Array(4).fill("A good place to start"));
    expect(new Set(p.map((x) => x.intent)).size).toBe(p.length);
  });

  it("only suggests phrasings the rules resolve to the stated objective", () => {
    const all = [
      ...predict({ ...calm, exam: { code: "CS2101", days: 2 }, lowAttendance: { code: "CS2102", percent: 60 }, overdueAssignments: 1, fees: { overdue: true, dueInDays: 0 }, overdueTasks: 1, classesToday: 2 }, noHistory, { hour: 8, weekday: 1 }, 20),
      ...predict({ ...calm, lowAttendance: { code: "CS2102", percent: 60 }, tomorrowLow: true }, noHistory, { hour: 20, weekday: 3 }, 20),
      ...predict(calm, noHistory, midweek, 20),
    ];
    for (const p of all) expect(detect(p.q).slots.intents[0], p.q).toBe(p.intent);
  });

  it("builds its context from the snapshot", () => {
    const ctx = predictContext({
      today: "2026-12-05", classesToday: 2, tasks: { overdue: 1 },
      attendance: [{ code: "CS2101", percent: 63.2 }, { code: "CS2102", percent: 72.3 }, { code: "MA2101", percent: null }],
      exams: [{ code: "MA2101", days: 7 }], assignments: [{ overdue: true }, { overdue: false }],
      fees: { overdue: false, nextDue: "2026-12-15", balancePaise: 100 }, tomorrow: [{ code: "CS2101" }],
    });
    expect(ctx).toEqual({ lowAttendance: { code: "CS2101", percent: 63.2 }, tomorrowLow: true, exam: { code: "MA2101", days: 7 }, overdueAssignments: 1, fees: { overdue: false, dueInDays: 10 }, overdueTasks: 1, classesToday: 2 });
  });
});

describe("proactive attention on Home (D2)", () => {
  it("leads only with records past a threshold, most pressing first, each opening a request the rules resolve", () => {
    const list = attentionFor({ ...calm, exam: { code: "CS2101", days: 2 }, lowAttendance: { code: "CS2102", percent: 68 }, tomorrowLow: true, fees: { overdue: true, dueInDays: -1 } });
    expect(list.map((a) => [a.key, a.headline, a.action])).toEqual([
      ["exam:CS2101", "Your CS2101 exam is in 2 days", "Open exam preparation"],
      ["attendance:CS2102", "CS2102 is at 68.0% and you have it tomorrow", "Open recovery plan"],
      ["fees:overdue", "A fee payment is overdue", "Open fee plan"],
    ]);
    for (const a of list) expect(detect(a.q).slots.intents[0]).toBe(a.intent);
  });

  it("stays quiet below the thresholds: an exam 4 days away, low attendance with no class tomorrow, fees not yet overdue", () => {
    expect(attentionFor(calm)).toEqual([]);
    expect(attentionFor({ ...calm, exam: { code: "CS2101", days: 4 }, lowAttendance: { code: "CS2102", percent: 60 }, tomorrowLow: false, fees: { overdue: false, dueInDays: 2 } })).toEqual([]);
  });
});
