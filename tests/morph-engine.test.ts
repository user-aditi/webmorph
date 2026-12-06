import { describe, expect, it } from "vitest";
import { detect } from "../src/morph/detect";
import { compose } from "../src/morph/compose";
import { decodeSlots, encodeSlots, morphHref } from "../src/morph/slots";
import { defaultSlots, intents, intentIds, stepIds, steps, type Slots } from "../src/morph/catalog";

const slots = (patch: Partial<Slots>): Slots => ({ ...defaultSlots, ...patch });

describe("intent detection", () => {
  it.each([
    ["can I skip tomorrow's classes?", "attendance_recovery"],
    ["prepare me for my DSA exam", "exam_prep"],
    ["what is my CGPA", "performance"],
    ["am I eligible for placements", "placement"],
    ["how much fee is pending", "fees"],
    ["plan my week", "week_plan"],
    ["which assignments are pending", "coursework"],
    ["any new notices?", "campus"],
    ["what is the attendance policy", "question"],
    ["when is the next holiday", "question"],
    ["what scholarships can I get", "question"],
    ["where is my bonafide certificate", "request_status"],
  ])("maps %s to %s", (q, intent) => {
    const d = detect(q);
    expect(d.slots.intents[0]).toBe(intent);
    expect(d.unsupported).toBeNull();
  });
  it("extracts constraints: subject code, target, horizon, skip simulation and presentation", () => {
    const d = detect("can I bunk CS2101 tomorrow and still keep 80%? make it compact with bigger text");
    expect(d.slots).toMatchObject({ subject: "CS2101", targetBasisPoints: 8000, horizon: "tomorrow", skipTomorrow: true, density: "compact", textScale: "large" });
  });
  it("detects compound objectives in the order of emphasis", () => {
    const d = detect("attendance and exams this week");
    expect(d.slots.intents).toEqual(["attendance_recovery", "exam_prep"]);
    expect(d.slots.horizon).toBe("week");
    expect(d.needsModel).toBe(false);
  });
  it("refuses writes, payments, prediction and out-of-scope requests without composing", () => {
    for (const q of ["pay my fees now", "change my attendance", "predict my grades", "book a flight"]) expect(detect(q).unsupported).not.toBeNull();
  });
  it("asks the model only when rules are unsure", () => {
    expect(detect("I feel lost and don't know where to start").needsModel).toBe(true);
    expect(detect("show my attendance").needsModel).toBe(false);
  });
  it("treats refinements as follow-ups that preserve the prior view", () => {
    const prior = slots({ intents: ["exam_prep"], subject: "CS2101", horizon: "week" });
    const d = detect("make it compact and hide notices", prior);
    expect(d.followUp).toBe(true);
    expect(d.slots).toMatchObject({ intents: ["exam_prep"], subject: "CS2101", horizon: "week", density: "compact" });
    expect(d.slots.hide).toContain("notices");
    expect(detect("also show fees", prior).slots.intents).toEqual(["exam_prep", "fees"]);
  });
  it("detects urgency and accessibility signals", () => {
    expect(detect("urgent: what's due today").slots.urgent).toBe(true);
    expect(detect("show attendance in high contrast").slots.contrast).toBe(true);
  });
});

describe("deterministic composition", () => {
  it("follows the primary workflow order (interaction sequence)", () => {
    const layout = compose(slots({ intents: ["attendance_recovery"] }));
    expect(layout.steps.map((s) => s.id)).toEqual(intents.attendance_recovery.workflow.map((w) => w.step));
    expect(layout.steps[0].size).toBe("hero");
  });
  it("is stable for equal inputs", () => {
    const a = compose(slots({ intents: ["placement", "performance"] }), { eligibility: 0.4 });
    const b = compose(slots({ intents: ["placement", "performance"] }), { eligibility: 0.4 });
    expect(a).toEqual(b);
  });
  it("merges compound workflows without duplicates and bounds the step count", () => {
    const layout = compose(slots({ intents: ["exam_prep", "attendance_recovery", "week_plan"] }));
    const ids = layout.steps.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeLessThanOrEqual(6);
    expect(ids[0]).toBe("exam_countdown");
  });
  it("applies pins, hides and learned preferences", () => {
    const layout = compose(slots({ intents: ["exam_prep"] }), {}, { pinned: ["tasks"], hidden: ["study_material"], weight: {} });
    expect(layout.steps[0].id).toBe("tasks");
    expect(layout.steps.map((s) => s.id)).not.toContain("study_material");
    expect(layout.dropped).toContain("study_material");
  });
  it("urgent mode promotes the most time-critical informational step", () => {
    const layout = compose(slots({ intents: ["week_plan"], urgent: true }), { assignments: 0.95, tasks: 1 });
    expect(layout.mode).toBe("urgent");
    expect(layout.steps[0].id).toBe("assignments");
  });
  it("adapts to device and density: fewer steps and single column on mobile", () => {
    const mobile = compose(slots({ intents: ["subject_focus"] }), {}, undefined, "mobile");
    expect(mobile.steps.length).toBeLessThanOrEqual(5);
    expect(mobile.columns).toBe(1);
    expect(mobile.steps.every((s) => s.size !== "half")).toBe(true);
  });
  it("narrows to requested steps with only", () => {
    const layout = compose(slots({ intents: ["placement"], only: ["career"] }));
    expect(layout.steps.map((s) => s.id)).toEqual(["career"]);
  });
  it("registry is closed and every workflow references registered steps", () => {
    for (const id of intentIds) for (const w of intents[id].workflow) expect(stepIds).toContain(w.step);
    for (const id of stepIds) expect(steps[id].source.startsWith("/")).toBe(true);
  });
});

describe("view encoding", () => {
  it("round-trips typed slots and rejects tampering", () => {
    const value = slots({ intents: ["fees"], hide: ["fee_ledger"], density: "compact" });
    expect(decodeSlots(encodeSlots(value))).toEqual(value);
    expect(decodeSlots("not-base64!")).toBeNull();
    const forged = Buffer.from(JSON.stringify({ ...value, intents: ["grades.update"] })).toString("base64url");
    expect(decodeSlots(forged)).toBeNull();
    const extra = Buffer.from(JSON.stringify({ ...value, ownerId: "someone" })).toString("base64url");
    expect(decodeSlots(extra)).toBeNull();
  });
  it("builds local morph URLs only", () => {
    expect(morphHref("plan my week")).toBe("/portal/student/morph?q=plan+my+week");
  });
});
