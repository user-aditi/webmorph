// Project-authored records for the three example students, built from the programme curricula so each one is a
// believable, internally consistent student. Local databases only. Re-running rebuilds the seeded academic records
// (offerings, classes, attendance, exams, marks, results, fees) to exactly this description; work the student made in
// the portal (tasks, uploads, applications, requests) is never deleted, and seeded examples of it are only added
// when missing. Supersedes the earlier seed-portal-work, seed-student-features and seed-connected-academics scripts.
import { getDatabase } from "../src/services/database";
import { getServerEnv } from "../src/services/env";
import { publicEventWhere } from "../src/domain/university/public-queries";
import { assertBrowserTestDatabase } from "./e2e-environment";
import { assertSeedTarget } from "./seed-target";
import { academicToday } from "../src/services/clock";

const db = getDatabase();
const institutionId = "wmu";
const CURRENT = "wmu-2026-27-odd";
const CLASSES_FROM = "2026-08-03", CLASSES_TO = "2026-12-11";
// Classes before the academic date (DEMO_DATE when set) are held and marked; today's and later are scheduled.
const dayBefore = (d: string) => new Date(Date.parse(d + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
const HELD_UNTIL = [dayBefore(academicToday()), CLASSES_FROM, CLASSES_TO].sort()[1];

type Marks3 = [number, number, number | null];   // IA 1 /10, mid-semester /15, IA 2 /15 (null: being evaluated)
type Subject = { code: string; attendance: number; marks: Marks3; submitted: [boolean, boolean]; excused?: number };
type Fee = { term: string; head: string; amount: number; paid: number; due: string; paidOn?: string };
type Profile = {
  key: string; email: string; cohortId: string; room: string;
  current: Subject[];
  history: { term: string; marks: Record<string, number> }[];
  fees: Fee[];
  tasks: { key: string; title: string; due: string | null; done?: boolean }[];
  skills: string[];
  applications: { key: string; company: string; role: string; status: string; appliedOn: string; notes: string }[];
};

const rupees = (n: number) => n * 100;
const paidTerms = (terms: string[], tuition: number, exam: number): Fee[] => terms.flatMap((term, i) => {
  const year = Number(term.slice(4, 8)) + (term.endsWith("even") ? 1 : 0), month = term.endsWith("even") ? "01" : "07";
  const due = `${year}-${month}-31`, paidOn = `${year}-${month}-${String(18 + i).padStart(2, "0")}`;
  return [{ term, head: "Tuition", amount: tuition, paid: tuition, due, paidOn }, { term, head: "Examination", amount: exam, paid: exam, due, paidOn }];
});

const profiles: Profile[] = [
  {
    // Semester 3, B.Tech CSE. Attendance short in two subjects, two assignments overdue, part of the fee still due.
    key: "aarav", email: "aarav.sharma@example.invalid", cohortId: "wmu-btech-cse-2025", room: "AB1-204",
    current: [
      { code: "MA2101", attendance: 84, marks: [7, 10, 11], submitted: [true, false] },
      { code: "CS2101", attendance: 63, marks: [5, 8, 9], submitted: [false, false] },
      { code: "CS2102", attendance: 71, marks: [6, 9, null], submitted: [true, false] },
      { code: "CS2103", attendance: 79, marks: [8, 12, 12], submitted: [true, true] },
      { code: "EC2111", attendance: 88, marks: [7, 11, 10], submitted: [false, false] },
      { code: "HS2101", attendance: 92, marks: [8, 12, 13], submitted: [true, false] },
    ],
    history: [
      { term: "wmu-2025-26-odd", marks: { MA1101: 68, PH1101: 72, EC1101: 61, CS1101: 84, ME1101: 58, HS1101: 76, HS1191: 80 } },
      { term: "wmu-2025-26-even", marks: { MA1201: 64, CY1201: 70, CS1201: 88, ME1201: 74, ME1202: 55, HS1201: 79, HS1291: 82 } },
    ],
    fees: [
      ...paidTerms(["wmu-2025-26-odd", "wmu-2025-26-even"], 62500, 1800),
      { term: CURRENT, head: "Tuition", amount: 62500, paid: 30000, due: "2026-12-15", paidOn: "2026-07-24" },
      { term: CURRENT, head: "Library", amount: 2000, paid: 2000, due: "2026-08-14", paidOn: "2026-07-24" },
      { term: CURRENT, head: "Examination", amount: 1800, paid: 0, due: "2026-12-15" },
    ],
    tasks: [
      { key: "meet-cs2101", title: "Meet Dr. Meera Rao about CS2101 attendance", due: "2026-12-07" },
      { key: "revise-pipelining", title: "Revise pipelining hazards for CS2102", due: "2026-12-03" },
      { key: "pay-tuition", title: "Pay the remaining tuition", due: "2026-12-14" },
    ],
    skills: ["Java", "Python", "SQL", "Git"],
    applications: [{ key: "nivara", company: "Nivara Labs", role: "Software engineering intern", status: "applied", appliedOn: "2026-11-24", notes: "Online test expected in January." }],
  },
  {
    // Semester 5, B.Tech ECE. Strong results in all four earlier semesters, steady attendance, fees cleared, interviewing.
    key: "ananya", email: "ananya.iyer@example.invalid", cohortId: "wmu-btech-ece-2024", room: "AB1-306",
    current: [
      { code: "EC3101", attendance: 94, marks: [10, 14, 14], submitted: [true, true] },
      { code: "EC3102", attendance: 91, marks: [9, 14, 13], submitted: [true, true] },
      { code: "EC3103", attendance: 97, marks: [10, 15, 14], submitted: [true, false] },
      { code: "EC3104", attendance: 89, marks: [9, 13, null], submitted: [true, true] },
      { code: "EC4501", attendance: 93, marks: [9, 14, 15], submitted: [true, false] },
      { code: "CS4601", attendance: 95, marks: [10, 14, 14], submitted: [true, true] },
    ],
    history: [
      { term: "wmu-2024-25-odd", marks: { MA1101: 91, PH1101: 88, EC1101: 94, CS1101: 86, ME1101: 82, HS1101: 90, HS1191: 85 } },
      { term: "wmu-2024-25-even", marks: { MA1201: 89, CY1201: 84, CS1201: 92, ME1201: 87, ME1202: 90, HS1201: 93, HS1291: 88 } },
      { term: "wmu-2025-26-odd", marks: { MA2102: 87, EC2101: 92, EC2102: 95, EC2111: 90, EC2103: 88, HS2101: 91 } },
      { term: "wmu-2025-26-even", marks: { MA2201: 93, EC2201: 89, EC2202: 86, EC2203: 91, EC2204: 96, HS2291: 90 } },
    ],
    fees: [
      ...paidTerms(["wmu-2024-25-odd", "wmu-2024-25-even", "wmu-2025-26-odd", "wmu-2025-26-even"], 62500, 1800),
      { term: CURRENT, head: "Tuition", amount: 62500, paid: 62500, due: "2026-08-14", paidOn: "2026-07-21" },
      { term: CURRENT, head: "Hostel", amount: 48000, paid: 48000, due: "2026-08-14", paidOn: "2026-07-21" },
      { term: CURRENT, head: "Mess", amount: 24000, paid: 24000, due: "2026-08-14", paidOn: "2026-07-21" },
      { term: CURRENT, head: "Examination", amount: 1800, paid: 1800, due: "2026-12-15", paidOn: "2026-11-02" },
    ],
    tasks: [
      { key: "nivara-interview", title: "Prepare for the Nivara Labs technical interview", due: "2026-12-09" },
      { key: "vlsi-record", title: "Finish the EC3103 lab record", due: "2026-12-08" },
      { key: "hostel-even", title: "Confirm hostel room for the even semester", due: "2026-11-28", done: true },
    ],
    skills: ["Verilog", "MATLAB", "Python", "Embedded C", "PCB design"],
    applications: [
      { key: "nivara", company: "Nivara Labs", role: "Software engineering intern", status: "interview", appliedOn: "2026-11-10", notes: "Technical interview on 10 December." },
      { key: "texel", company: "Texel Semiconductors", role: "Design verification intern", status: "applied", appliedOn: "2026-11-26", notes: "" },
    ],
  },
  {
    // Semester 3, BBA. One backlog from semester 1, a tuition instalment overdue, mixed attendance and coursework.
    key: "kabir", email: "kabir.mehta@example.invalid", cohortId: "wmu-bba-2025", room: "AB2-105",
    current: [
      { code: "BA2101", attendance: 81, marks: [7, 10, 11], submitted: [true, false] },
      { code: "BA2102", attendance: 68, marks: [5, 7, 8], submitted: [false, false] },
      { code: "BA2103", attendance: 77, marks: [6, 9, null], submitted: [true, false] },
      { code: "BA2104", attendance: 90, marks: [8, 11, 12], submitted: [true, true], excused: 2 },
      { code: "BA2105", attendance: 74, marks: [6, 8, 9], submitted: [false, false] },
    ],
    history: [
      { term: "wmu-2025-26-odd", marks: { BA1101: 66, BA1102: 58, BA1103: 61, BA1104: 34, HS1101: 71, HS1191: 75 } },
      { term: "wmu-2025-26-even", marks: { BA1201: 72, BA1202: 63, BA1203: 57, BA1204: 68, BA1205: 64, HS1291: 78 } },
    ],
    fees: [
      ...paidTerms(["wmu-2025-26-odd", "wmu-2025-26-even"], 41000, 1500),
      { term: "wmu-2025-26-even", head: "Late fee", amount: 500, paid: 500, due: "2026-02-15", paidOn: "2026-02-20" },
      { term: CURRENT, head: "Tuition", amount: 41000, paid: 20500, due: "2026-11-20", paidOn: "2026-07-30" },
      { term: CURRENT, head: "Library", amount: 1500, paid: 1500, due: "2026-08-14", paidOn: "2026-07-30" },
      { term: CURRENT, head: "Examination", amount: 1500, paid: 0, due: "2026-12-15" },
      { term: CURRENT, head: "Supplementary exam (BA1104)", amount: 750, paid: 0, due: "2026-12-10" },
    ],
    tasks: [
      { key: "supplementary", title: "Register for the BA1104 supplementary exam", due: "2026-12-10" },
      { key: "instalment", title: "Pay the overdue tuition instalment", due: "2026-12-06" },
    ],
    skills: ["Excel", "Tally", "Market research"],
    applications: [],
  },
];

// Department → faculty who teach its subjects (fictional people provisioned from the persona fixture).
const facultyByDepartment: Record<string, string[]> = {
  "wmu-cse": ["meera.rao@example.invalid", "rohan.kulkarni@example.invalid"],
  "wmu-ece": ["arjun.bhat@example.invalid", "lakshmi.narayanan@example.invalid"],
  "wmu-sh": ["kavita.menon@example.invalid"],
  "wmu-mgt": ["sameer.kapoor@example.invalid", "ritu.agarwal@example.invalid"],
  "wmu-me": ["imran.qureshi@example.invalid"],
};
const fixedFaculty: Record<string, string> = { CS2101: "meera.rao@example.invalid", CS2102: "rohan.kulkarni@example.invalid", CS2103: "meera.rao@example.invalid", CS4601: "rohan.kulkarni@example.invalid" };
const labRoom: Record<string, string> = { "wmu-cse": "AB1-L02", "wmu-ece": "AB1-L05", "wmu-mgt": "AB2-L01", "wmu-sh": "SB-L01", "wmu-me": "AB1-W01" };

// Authored assignment questions; other subjects get prompts from their title.
const authoredQuestions: Record<string, [string[], string[]]> = {
  CS2101: [["Compare arrays and singly linked lists for insertion, deletion and random access. Give the time complexity of each.", "Trace insertion sort on [29, 10, 14, 37, 13] and show the array after every pass.", "Write an algorithm to reverse a singly linked list in place. State its time and space complexity.", "Prove that a binary tree with n nodes has exactly n − 1 edges.", "Explain why binary search needs a sorted array. How many comparisons does it make in the worst case for n = 1024?"],
    ["Implement a stack using two queues. Analyse push and pop.", "Given a weighted graph of six campus buildings (supplied in class), find the shortest path from the library to the hostel with Dijkstra's algorithm, showing each step.", "Design a hash table with chaining for 1,000 roll numbers. Choose a hash function and justify the table size.", "Write a short report comparing merge sort and quicksort on 10,000 random integers, with your measured running times."]],
  CS2102: [["Convert 1011 0110₂ to decimal and hexadecimal, and represent −45 in 8-bit two's complement.", "Draw the datapath of a single-cycle processor and label where an R-type instruction reads and writes registers.", "Explain the difference between RISC and CISC with one example instruction from each.", "A program runs 2 × 10⁹ instructions at a CPI of 1.5 on a 2 GHz clock. Find its execution time.", "Describe how a carry-lookahead adder is faster than a ripple-carry adder for 16-bit addition."],
    ["Draw a five-stage pipeline diagram for four dependent instructions and mark every hazard.", "Show how forwarding removes the data hazard between “add r1, r2, r3” and “sub r4, r1, r5”.", "A direct-mapped cache has 64 lines of 16 bytes. Split a 32-bit address into tag, index and offset.", "Compute the average memory access time for a 2 ns hit time, 5 % miss rate and 80 ns miss penalty."]],
};
const questionsFor = (code: string, title: string, n: 1 | 2) => authoredQuestions[code]?.[n - 1] ?? (n === 1
  ? [`Explain three core concepts of ${title} in your own words.`, `Solve the practice problems given in class for ${title}, showing your working.`, `Give one real-world example where ${title} is applied, and describe it briefly.`]
  : [`Prepare a short worked example that applies the topics of ${title}.`, `State the assumptions in your example and what would change if one of them did not hold.`]);
const updates = [
  ["End-semester syllabus confirmed", "All five units are in scope for the end-semester examination. Practice papers are on the Practice papers page."],
  ["Assignment 2 guidance", "Show your working for every question. Typed or neatly scanned handwritten answers are both accepted as one PDF."],
  ["Doubt-clearing session", "A doubt-clearing session will be held in the regular classroom during the last week of classes."],
];

const PERIODS = [540, 600, 675, 735, 840, 900]; // 09:00 10:00 11:15 12:15 14:00 15:00
const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (date: string, n: number) => iso(new Date(Date.parse(date + "T00:00:00Z") + n * 86400000));
const idPart = (s: string) => s.replace(/^wmu-/, "").toLowerCase();
const tinyPdf = (title: string) => Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length ${44 + title.length}>>stream\nBT /F1 14 Tf 72 760 Td (${title.replace(/[()\\]/g, "")}) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n`);

/** A clash-free weekly timetable: theory subjects meet three times; integrated ones twice plus a two-hour lab. */
function weekPlan(subjects: { code: string; integrated: boolean }[]) {
  const used = new Set<string>(), plan: { code: string; weekday: number; start: number; minutes: number; lab: boolean }[] = [];
  subjects.forEach(({ code, integrated }, i) => {
    const days = new Set<number>();
    if (integrated) for (let k = 0; k < 5; k++) {
      const day = (i + k) % 5 + 1;
      if (used.has(`${day}-840`) || used.has(`${day}-900`)) continue;
      used.add(`${day}-840`); used.add(`${day}-900`); days.add(day);
      plan.push({ code, weekday: day, start: 840, minutes: 120, lab: true }); break;
    }
    const lectures = integrated ? 2 : 3;
    for (let n = 0, k = 0; n < lectures && k < 30; k++) {
      const day = (i * 2 + k) % 5 + 1, period = PERIODS[(i + k) % 4];
      if (days.has(day) || used.has(`${day}-${period}`)) continue;
      used.add(`${day}-${period}`); days.add(day); n++;
      plan.push({ code, weekday: day, start: period, minutes: 60, lab: false });
    }
  });
  return plan;
}

async function main() {
  const env = getServerEnv();
  assertSeedTarget(env.DATABASE_URL);
  if (process.env.WEBMORPH_E2E === "1") assertBrowserTestDatabase(env.DATABASE_URL);

  const terms = new Map((await db.academicTerm.findMany({ where: { institutionId } })).map((t) => [t.id, t]));
  if (!terms.has(CURRENT)) throw new Error("Seed the university structure first.");
  const faculty = new Map((await db.membership.findMany({ where: { institutionId, role: "faculty", status: "active" }, include: { user: { select: { email: true } } } })).map((m) => [m.user.email, m.id]));
  const holidays = await db.calendarEvent.findMany({ where: { AND: [publicEventWhere, { category: "holiday", endsOn: { gte: new Date(CLASSES_FROM) }, startsOn: { lte: new Date(CLASSES_TO) } }] }, select: { startsOn: true, endsOn: true } });
  const isHoliday = (date: string) => holidays.some((h) => iso(h.startsOn) <= date && date <= iso(h.endsOn));

  // Remove the earlier generic demonstration groups (shared by every student) before building per-cohort ones.
  const old = (await db.portalOffering.findMany({ where: { origin: "project_authored", OR: [{ id: { startsWith: "demo-" } }, { id: { startsWith: "recorded-" } }] }, select: { id: true } })).map((o) => o.id);
  const planned: string[] = [];
  let built = 0;

  for (const p of profiles) {
    const member = await db.membership.findFirst({ where: { institutionId, role: "student", status: "active", user: { email: p.email } }, include: { profile: true, user: { select: { id: true } } } });
    if (!member) throw new Error(`Provision example people first (${p.key} is missing).`);
    if (member.profile?.cohortId !== p.cohortId) throw new Error(`${p.key} is not in ${p.cohortId}; run provisioning again.`);
    const codes = [...p.current.map((s) => s.code), ...p.history.flatMap((h) => Object.keys(h.marks))];
    const courses = new Map((await db.courseDefinition.findMany({ where: { institutionId, code: { in: codes } } })).map((c) => [c.code, c]));
    for (const code of codes) if (!courses.has(code)) throw new Error(`Course ${code} is missing from the catalogue.`);
    const teacher = (code: string, i: number) => {
      const email = fixedFaculty[code] ?? facultyByDepartment[courses.get(code)!.departmentId]?.[i % (facultyByDepartment[courses.get(code)!.departmentId]?.length ?? 1)];
      const id = email ? faculty.get(email) : [...faculty.values()][0];
      if (!id) throw new Error("Provision the faculty in the persona fixture first.");
      return id;
    };
    const offeringId = (term: string, code: string) => `${idPart(p.cohortId)}-${idPart(term)}-${code.toLowerCase()}`;
    const ids = [...p.current.map((s) => offeringId(CURRENT, s.code)), ...p.history.flatMap((h) => Object.keys(h.marks).map((c) => offeringId(h.term, c)))];
    planned.push(...ids);

    await db.$transaction(async (tx) => {
      // Rebuild: clear seeded academic records for this student's groups and the student's seeded fee lines.
      const clear = [...ids, ...old];
      await tx.studentAttendanceMark.deleteMany({ where: { session: { offeringId: { in: clear } } } });
      await tx.studentClassSession.deleteMany({ where: { offeringId: { in: clear } } });
      await tx.studentTimetableSlot.deleteMany({ where: { offeringId: { in: clear } } });
      await tx.studentExam.deleteMany({ where: { offeringId: { in: clear } } });
      await tx.studentResult.deleteMany({ where: { OR: [{ offeringId: { in: clear } }, { studentMembershipId: member.id, origin: "project_authored" }] } });
      await tx.studentSubjectRecord.deleteMany({ where: { OR: [{ offeringId: { in: clear } }, { studentMembershipId: member.id, origin: "project_authored" }] } });
      await tx.portalCourseUpdate.deleteMany({ where: { offeringId: { in: old } } });
      await tx.studentAssignment.deleteMany({ where: { offeringId: { in: old } } });
      await tx.portalEnrollment.deleteMany({ where: { OR: [{ offeringId: { in: old } }, { studentMembershipId: member.id, offeringId: { notIn: ids } }] } });
      await tx.portalOffering.deleteMany({ where: { id: { in: old } } });
      await tx.studentFeeLine.deleteMany({ where: { studentMembershipId: member.id, origin: "project_authored" } });
    }, { timeout: 60000 });
    old.length = 0; // removed with the first student

    const enrol = async (id: string, term: string, code: string, i: number, status: string) => {
      const course = courses.get(code)!;
      await db.portalOffering.upsert({ where: { id }, create: { id, institutionId, courseId: course.id, termId: term, cohortId: p.cohortId, facultyMembershipId: teacher(code, i), status, origin: "project_authored" }, update: { facultyMembershipId: teacher(code, i), status } });
      await db.portalEnrollment.upsert({ where: { offeringId_studentMembershipId: { offeringId: id, studentMembershipId: member.id } }, create: { institutionId, offeringId: id, studentMembershipId: member.id }, update: {} });
      return course;
    };

    // Earlier semesters: archived groups with released results.
    for (const h of p.history) {
      const term = terms.get(h.term)!;
      const released = new Date(term.endsOn.getTime() + 21 * 86400000);
      for (const [i, [code, marks]] of Object.entries(h.marks).entries()) {
        const id = offeringId(h.term, code), course = await enrol(id, h.term, code, i, "archived");
        await db.studentResult.create({ data: { id: `${member.id}-${id}`, studentMembershipId: member.id, offeringId: id, marks, maximum: 100, credits: course.credits, status: "released", releasedOn: released } });
      }
    }

    // Current semester.
    const subjects = p.current.map((s) => ({ ...s, course: courses.get(s.code)! }));
    const week = weekPlan(subjects.map((s) => ({ code: s.code, integrated: s.course.kind === "integrated" })));
    const endSem = ["2026-12-12", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"];
    for (const [i, s] of subjects.entries()) {
      const id = offeringId(CURRENT, s.code);
      await enrol(id, CURRENT, s.code, i, "active");
      const slots = week.filter((w) => w.code === s.code);
      const lab = labRoom[s.course.departmentId] ?? p.room;
      await db.studentTimetableSlot.createMany({ data: slots.map((w) => ({ id: `${id}-slot-${w.weekday}-${w.start}`, offeringId: id, weekday: w.weekday, startMinute: w.start, durationMinute: w.minutes, room: w.lab ? lab : p.room })) });

      // Every class from the start of teaching to the last week; one class in September was cancelled.
      const sessions: { id: string; date: string; slot: typeof slots[number]; status: string }[] = [];
      let cancelled = false;
      for (let date = CLASSES_FROM; date <= CLASSES_TO; date = addDays(date, 1)) {
        const weekday = new Date(date + "T00:00:00Z").getUTCDay();
        for (const slot of slots.filter((w) => w.weekday === weekday)) {
          if (isHoliday(date)) continue;
          const cancel = !cancelled && date >= "2026-09-14"; if (cancel) cancelled = true;
          sessions.push({ id: `${id}-class-${date}-${slot.start}`, date, slot, status: cancel ? "cancelled" : date <= HELD_UNTIL ? "finalized" : "scheduled" });
        }
      }
      await db.studentClassSession.createMany({ data: sessions.map((c) => {
        const [y, m, d] = c.date.split("-").map(Number);
        return { id: c.id, offeringId: id, startsAt: new Date(Date.UTC(y, m - 1, d, 0, c.slot.start - 330)), durationMinute: c.slot.minutes, status: c.status, room: c.slot.lab ? lab : p.room };
      }) });
      // Absences spread evenly to give the stated percentage; excused (medical) absences are not counted as held.
      const held = sessions.filter((c) => c.status === "finalized"), rate = 1 - s.attendance / 100;
      await db.studentAttendanceMark.createMany({ data: held.map((c, k) => ({
        sessionId: c.id, studentMembershipId: member.id,
        status: s.excused && k >= 20 && k < 20 + s.excused ? "excused" : Math.floor((k + 1) * rate) > Math.floor(k * rate) ? "absent" : "present",
      })) });

      // Assessment plan: three components already held, the end-semester examination ahead.
      const exams = [["assessment-1", "Internal assessment 1", addDays("2026-08-24", i), 60, 300], ["mid-semester", "Mid-semester examination", addDays("2026-10-05", i), 90, 270], ["assessment-2", "Internal assessment 2", addDays("2026-11-16", i), 60, 300], ["end-semester", "End-semester examination", endSem[i] ?? addDays("2026-12-18", i), 180, 240]] as const;
      await db.studentExam.createMany({ data: exams.map(([suffix, title, date, minutes, utcMinute]) => ({ id: `${id}-${suffix}`, offeringId: id, title, startsAt: new Date(Date.parse(date + "T00:00:00Z") + utcMinute * 60000), durationMinute: minutes, room: suffix === "end-semester" ? (i % 2 ? "Examination Hall B" : "Examination Hall A") : p.room })) });
      const [ia1, mid, ia2] = s.marks;
      await db.studentSubjectRecord.create({ data: { studentMembershipId: member.id, offeringId: id, marks: [
        { assessment: "Internal assessment 1", obtained: ia1, maximum: 10 }, { assessment: "Mid-semester examination", obtained: mid, maximum: 15 },
        { assessment: "Internal assessment 2", obtained: ia2, maximum: 15 }, { assessment: "End-semester examination", obtained: null, maximum: 60 }] } });

      // Two assignments: the first was due in late November, the second is due in the last week of classes.
      for (const n of [1, 2] as const) {
        const aid = `${id}-assignment-${n}`, questions = questionsFor(s.code, s.course.title, n);
        const data = { title: n === 1 ? "Concepts and problem solving" : "Applied exercise", description: n === 1 ? `Explain the core concepts of ${s.course.title} and solve the supplied practice problems.` : `Prepare a short worked example applying the topics in ${s.course.title}.`, questions, dueOn: n === 1 ? addDays("2026-11-20", i * 2) : addDays("2026-12-07", i), maxMarks: 20 };
        await db.studentAssignment.upsert({ where: { id: aid }, create: { id: aid, offeringId: id, ...data }, update: data });
        const key = { studentMembershipId_kind_recordKey: { studentMembershipId: member.id, kind: "assignment", recordKey: aid } };
        if (s.submitted[n - 1] && !await db.studentFile.findUnique({ where: key, select: { id: true } })) {
          const bytes = tinyPdf(`${s.code} assignment ${n}`);
          await db.studentFile.create({ data: { studentMembershipId: member.id, kind: "assignment", recordKey: aid, filename: `${s.code}-assignment-${n}.pdf`, mime: "application/pdf", size: bytes.length, bytes } });
        }
      }
      const [title, body] = updates[i % updates.length];
      await db.portalCourseUpdate.upsert({ where: { id: `${id}-update-1` }, create: { id: `${id}-update-1`, institutionId, offeringId: id, authorMembershipId: teacher(s.code, i), title, body, createdAt: new Date(Date.UTC(2026, 10, 25 + i, 6)) }, update: { title, body } });
    }

    await db.studentFeeLine.createMany({ data: p.fees.map((f) => ({
      id: `${member.id}-${f.term}-${f.head.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, studentMembershipId: member.id, termId: f.term, termName: terms.get(f.term)!.name, head: f.head,
      amountPaise: rupees(f.amount), paidPaise: rupees(f.paid), dueOn: f.due, paidOn: f.paid ? f.paidOn ?? null : null,
      reference: f.paid ? `CM-${idPart(f.term).toUpperCase()}-${f.head.toUpperCase().replace(/[^A-Z0-9]+/g, "")}` : null,
    })) });

    // Seeded examples of the student's own work: added only when missing, never overwritten or removed.
    for (const t of p.tasks) {
      const creationKey = `demo-seed-${t.key}`;
      if (!await db.task.findUnique({ where: { ownerId_creationKey: { ownerId: member.user.id, creationKey } }, select: { id: true } }))
        await db.task.create({ data: { ownerId: member.user.id, creationKey, title: t.title, dueDate: t.due, status: t.done ? "completed" : "pending" } });
    }
    if (!await db.studentCareerProfile.findUnique({ where: { studentMembershipId: member.id } }))
      await db.studentCareerProfile.create({ data: { studentMembershipId: member.id, skills: p.skills } });
    for (const a of p.applications) {
      const creationKey = `demo-seed-${a.key}`;
      if (!await db.studentCareerApplication.findFirst({ where: { studentMembershipId: member.id, creationKey }, select: { id: true } }))
        await db.studentCareerApplication.create({ data: { studentMembershipId: member.id, creationKey, company: a.company, role: a.role, status: a.status, appliedOn: a.appliedOn, notes: a.notes } });
    }
    built++;
  }
  console.log(`Example students rebuilt: ${built} students, ${planned.length} subject groups; the students' own tasks, uploads and applications kept.`);
}

main().catch((e: unknown) => { console.error(e instanceof Error ? e.message : "Example student seed failed."); process.exitCode = 1; }).finally(() => db.$disconnect());
