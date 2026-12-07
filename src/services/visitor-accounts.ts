import { randomInt } from "node:crypto";
import type { Prisma } from "../generated/prisma/client";
import personaFixture from "../../fixtures/university/personas.json";
import { getAuth, isLoopbackOrigin } from "./auth";
import { getDatabase } from "./database";
import { demoStudents } from "./demo-sign-in";
import { hashed, hourWindow, limitFromEnv, reserveWindows } from "./rate-windows";

/**
 * Visitor accounts for a local demonstration, such as a judge's clone (DEMO_SIGNUP=true, loopback origin only). A visitor creates an account and picks one of the three
 * example students' situations; the new student joins that student's class groups and gets a private copy of that
 * student's own records (attendance marks, marks, results, fees, seeded tasks and placement entries). Nothing is
 * shared back: the example students and other visitors never see it. `npm run demo:reset` removes every visitor.
 * The sign-up form is never on a hosted demo: the public link offers only the three example students (W-075). There,
 * with DEMO_PRIVATE_COPIES=true, the one-click students become private copies made by this same code (services/demo-copies).
 */
export const VISITOR_ACTOR = "demo-sign-up";
export type StoryKey = (typeof demoStudents)[number]["key"];
export const storyKeys = demoStudents.map((s) => s.key) as [StoryKey, ...StoryKey[]];

export function visitorSignUpEnabled() {
  if (process.env.DEMO_SIGNUP !== "true") return false;
  return isLoopbackOrigin();
}

export class VisitorError extends Error {
  constructor(public code: "EMAIL_TAKEN" | "TOO_MANY" | "FULL" | "UNAVAILABLE", public status: number) { super(code); }
}

const storyEmail = (key: StoryKey) => personaFixture.personas.find((p) => p.key === key)!.email;
/** Seeded files look like "CS2101-assignment-1.pdf"; anything a visitor uploaded to the example student is not copied. */
const seededFile = /^[A-Z]{2}\d{4}-assignment-[12]\.pdf$/;

/** Sign-ups allowed per client address per hour (when a trusted IP header is set) and visitors in total. */
const perAddressHour = () => limitFromEnv("DEMO_SIGNUP_PER_IP_HOUR", 3, 100);
const maxVisitors = () => limitFromEnv("DEMO_SIGNUP_MAX", 200, 5000);

export async function createVisitor(input: { name: string; email: string; password: string; story: StoryKey; ip: string | null; headers: Headers; perHour?: number; bucket?: string }) {
  const db = getDatabase();
  const source = await db.membership.findFirst({
    where: { role: "student", status: "active", user: { email: storyEmail(input.story) } },
    include: { profile: true, user: { select: { id: true } } },
  });
  if (!source?.profile) throw new VisitorError("UNAVAILABLE", 503);
  if (await db.user.findUnique({ where: { email: input.email }, select: { id: true } })) throw new VisitorError("EMAIL_TAKEN", 409);
  if (await db.accessAudit.count({ where: { actorId: VISITOR_ACTOR } }) >= maxVisitors()) throw new VisitorError("FULL", 503);
  if (input.ip && !await reserveWindows([{ key: `${input.bucket ?? "visitor-sign-up"}:${hashed("ip:" + input.ip)}`, window: hourWindow(Date.now()), limit: input.perHour ?? perAddressHour() }]))
    throw new VisitorError("TOO_MANY", 429);

  // Better Auth creates the user and password and returns the signed-in response (session cookie).
  const response = await getAuth().api.signUpEmail({ body: { name: input.name, email: input.email, password: input.password }, headers: input.headers, asResponse: true });
  if (!response.ok) throw new VisitorError(response.status === 422 ? "EMAIL_TAKEN" : "UNAVAILABLE", response.status === 422 ? 409 : 503);
  const user = await db.user.findUniqueOrThrow({ where: { email: input.email }, select: { id: true } });
  try {
    await db.$transaction((tx) => copyStory(tx, source, user.id, input.story), { timeout: 60_000 });
  } catch (error) {
    await db.user.delete({ where: { id: user.id } }).catch(() => undefined); // never leave a student without records
    throw error;
  }
  return response;
}

type Source = { id: string; institutionId: string; user: { id: string }; profile: { departmentId: string | null; cohortId: string | null; title: string } | null };

async function copyStory(tx: Prisma.TransactionClient, source: Source, userId: string, story: StoryKey) {
  const { institutionId } = source, S = source.id;
  const membership = await tx.membership.create({ data: { userId, institutionId, role: "student", status: "active" } });
  const T = membership.id;
  for (let attempt = 0; ; attempt++) {
    const universityNumber = "V" + String(randomInt(1_000_000, 9_999_999));
    if (await tx.universityProfile.findUnique({ where: { institutionId_universityNumber: { institutionId, universityNumber } }, select: { membershipId: true } })) {
      if (attempt > 5) throw new VisitorError("UNAVAILABLE", 503);
      continue;
    }
    await tx.universityProfile.create({ data: { membershipId: T, institutionId, universityNumber, title: source.profile!.title, departmentId: source.profile!.departmentId, cohortId: source.profile!.cohortId } });
    break;
  }
  const enrolments = await tx.portalEnrollment.findMany({ where: { studentMembershipId: S }, select: { offeringId: true } });
  await tx.portalEnrollment.createMany({ data: enrolments.map((e) => ({ institutionId, offeringId: e.offeringId, studentMembershipId: T })) });
  const marks = await tx.studentAttendanceMark.findMany({ where: { studentMembershipId: S }, select: { sessionId: true, status: true } });
  await tx.studentAttendanceMark.createMany({ data: marks.map((m) => ({ ...m, studentMembershipId: T })) });
  const records = await tx.studentSubjectRecord.findMany({ where: { studentMembershipId: S } });
  await tx.studentSubjectRecord.createMany({ data: records.map((r) => ({ studentMembershipId: T, offeringId: r.offeringId, marks: r.marks as Prisma.InputJsonValue, origin: r.origin })) });
  const results = await tx.studentResult.findMany({ where: { studentMembershipId: S } });
  await tx.studentResult.createMany({ data: results.map((r) => ({ id: `${T}-${r.offeringId}-${r.attempt}`, studentMembershipId: T, offeringId: r.offeringId, marks: r.marks, maximum: r.maximum, credits: r.credits, attempt: r.attempt, status: r.status, releasedOn: r.releasedOn, policyVersion: r.policyVersion, origin: r.origin })) });
  const fees = await tx.studentFeeLine.findMany({ where: { studentMembershipId: S, origin: "project_authored" } });
  await tx.studentFeeLine.createMany({ data: fees.map((f) => ({ id: f.id.startsWith(S) ? T + f.id.slice(S.length) : `${T}-${f.id}`, studentMembershipId: T, termId: f.termId, termName: f.termName, head: f.head, amountPaise: f.amountPaise, paidPaise: f.paidPaise, dueOn: f.dueOn, paidOn: f.paidOn, reference: f.reference, origin: f.origin })) });
  const files = await tx.studentFile.findMany({ where: { studentMembershipId: S, kind: "assignment" } });
  await tx.studentFile.createMany({ data: files.filter((f) => seededFile.test(f.filename)).map((f) => ({ studentMembershipId: T, kind: f.kind, recordKey: f.recordKey, filename: f.filename, mime: f.mime, size: f.size, bytes: f.bytes })) });
  const tasks = await tx.task.findMany({ where: { ownerId: source.user.id, creationKey: { startsWith: "demo-seed-" } } });
  await tx.task.createMany({ data: tasks.map((t) => ({ ownerId: userId, creationKey: t.creationKey, title: t.title, dueDate: t.dueDate, status: t.status })) });
  const career = await tx.studentCareerProfile.findUnique({ where: { studentMembershipId: S } });
  if (career) await tx.studentCareerProfile.create({ data: { studentMembershipId: T, skills: career.skills } });
  const applications = await tx.studentCareerApplication.findMany({ where: { studentMembershipId: S, creationKey: { startsWith: "demo-seed-" } } });
  await tx.studentCareerApplication.createMany({ data: applications.map((a) => ({ studentMembershipId: T, creationKey: a.creationKey, company: a.company, role: a.role, status: a.status, appliedOn: a.appliedOn, notes: a.notes })) });
  await tx.accessAudit.create({ data: { actorId: VISITOR_ACTOR, membershipId: T, action: "membership.visitor", detail: { story } } });
}

/** Deletes every visitor account and everything it holds. Returns the user ids removed (for clearing their memory). */
export async function removeVisitors() {
  const db = getDatabase();
  const memberships = (await db.accessAudit.findMany({ where: { actorId: VISITOR_ACTOR }, select: { membershipId: true } })).map((a) => a.membershipId);
  const users = (await db.membership.findMany({ where: { id: { in: memberships } }, select: { userId: true } })).map((m) => m.userId);
  await db.$transaction(async (tx) => {
    const requests = (await tx.portalRequest.findMany({ where: { studentMembershipId: { in: memberships } }, select: { id: true } })).map((r) => r.id);
    await tx.portalRequestMessage.deleteMany({ where: { requestId: { in: requests } } });
    await tx.portalRequest.deleteMany({ where: { id: { in: requests } } });
    await tx.portalCharge.deleteMany({ where: { studentMembershipId: { in: memberships } } });
    await tx.portalEnrollment.deleteMany({ where: { studentMembershipId: { in: memberships } } });
    await tx.user.deleteMany({ where: { id: { in: users } } }); // memberships, profiles, records, files, tasks and sessions cascade
    await tx.accessAudit.deleteMany({ where: { actorId: VISITOR_ACTOR } });
  }, { timeout: 60_000 });
  return users;
}
