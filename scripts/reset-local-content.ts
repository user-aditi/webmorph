// Test setup helper: removes content created or changed in the portal so db:seed restores the fixture state.
// Local only: refuses production and any non-loopback database. Never run against shared data.
import { getAuthOrigin } from "../src/services/auth";
import { getDatabase } from "../src/services/database";
import { getServerEnv } from "../src/services/env";
import { removeVisitors } from "../src/services/visitor-accounts";
import { assertBrowserTestDatabase } from "./e2e-environment";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to reset content in production.");
  getAuthOrigin();
  assertBrowserTestDatabase(getServerEnv().DATABASE_URL);
  const db = getDatabase();
  await removeVisitors(); // visitor accounts and private demo copies (E-100, G2)
  const counts = await db.$transaction(async (tx) => {
    // Work records are reset only in this already-validated isolated browser-test database.
    await tx.studentAttendanceMark.deleteMany({});
    await tx.studentClassSession.deleteMany({});
    await tx.studentResult.deleteMany({});
    await tx.studentFile.deleteMany({});
    await tx.studentCareerApplication.deleteMany({});
    await tx.studentCareerProfile.deleteMany({});
    await tx.studentSubjectRecord.deleteMany({});
    await tx.studentTimetableSlot.deleteMany({});
    await tx.studentExam.deleteMany({});
    await tx.studentAssignment.deleteMany({});
    await tx.studentFeeLine.deleteMany({});
    await tx.portalRequestMessage.deleteMany({});
    await tx.portalRequest.deleteMany({});
    await tx.portalCharge.deleteMany({});
    await tx.portalCourseUpdate.deleteMany({});
    await tx.portalEnrollment.deleteMany({});
    await tx.portalOffering.deleteMany({});
    await tx.portalWorkAudit.deleteMany({});
    const portal = { source: "portal" as const };
    const notices = await tx.notice.deleteMany({ where: portal });
    const events = await tx.calendarEvent.deleteMany({ where: portal });
    // A portal-changed policy is removed with all its versions; the seed recreates the fixture ones.
    const policies = (await tx.policy.findMany({ where: portal, select: { id: true } })).map((p) => p.id);
    const revisions = await tx.policyRevision.deleteMany({ where: { OR: [portal, { policyId: { in: policies } }] } });
    await tx.policy.deleteMany({ where: { id: { in: policies } } });
    const audit = await tx.contentAudit.deleteMany({});
    return { notices: notices.count, events: events.count, policies: policies.length, revisions: revisions.count, audit: audit.count };
  });
  console.log(`Reset portal content: ${counts.notices} notices, ${counts.events} calendar entries, ${counts.policies} policies, ${counts.revisions} policy versions, ${counts.audit} history rows.`);
  await db.$disconnect();
}
main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : "Content reset failed.");
  process.exitCode = 1;
  await getDatabase().$disconnect().catch(() => undefined);
});
