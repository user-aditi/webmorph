// Read-only, aggregate-only inventory. Never select account credentials, student records or raw prompts.
import { curriculumRows,loadUniversityStructure } from "../src/domain/university/structure";
import { loadUniversityContent } from "../src/domain/university/content";
import { loadSiteContent,siteContentContext } from "../src/domain/university/site-content";
import { getDatabase } from "../src/services/database";
import { getReadingCatalogue } from "../src/domain/university/library-queries";
import { readFileSync } from "node:fs";
async function main() {
  const structure=loadUniversityStructure(),content=loadUniversityContent(structure.institution),site=loadSiteContent(siteContentContext(structure.institution,structure,content));
  const problems=[...structure.problems,...content.problems,...site.problems];if(problems.length)throw new Error("Inventory fixtures failed validation.");
  const models=new Set([...readFileSync("prisma/schema.prisma","utf8").matchAll(/^model (\w+)\s*\{/gm)].map(match=>match[1]));
  const report:Record<string,unknown>={capturedAt:new Date().toISOString(),source:process.argv.includes("--database") ? "Validated fixtures plus current database aggregates":"Validated fixtures only",fixtures:{schools:structure.institution.schools.length,departments:structure.institution.departments.length,programmes:structure.institution.programmes.length,terms:structure.institution.terms.length,cohorts:structure.institution.cohorts.length,rooms:structure.rooms.length,sections:structure.sections.length,courses:structure.courses.length,syllabusUnits:structure.courses.reduce((n,c)=>n+c.units.length,0),syllabusTopics:structure.courses.reduce((n,c)=>n+c.units.reduce((m,u)=>m+u.topics.length,0),0),curriculumPlacements:curriculumRows("wmu",structure.curricula).length,offices:content.offices.length,calendarEntries:content.events.length,notices:content.notices.length,policies:content.policies.length,policyRevisions:content.policies.reduce((n,p)=>n+p.revisions.length,0),standingPages:site.pages.length,publicProfileRecords:site.people.length,facilities:site.facilities.length,admissionSchedules:site.admissions.length}};
  report.workflowTablePresence=Object.fromEntries(["CourseOffering","Enrollment","TeachingAssignment","Submission","AttendanceSession","ResultRelease","ServiceRequest","LedgerEntry"].map(name=>[name,models.has(name)]));
  report.scopeNote="Table presence is not proof of an implemented workflow. Database totals include drafts, archives and locally authored changes; fixtures are the baseline.";
  if(process.argv.includes("--database")) {
    const db=getDatabase(),scope={institutionId:"wmu"};
    const [counts,noticeStates,calendarStates,profiles,memberships,readings]=await Promise.all([
      Promise.all([db.institution.count({where:{id:"wmu"}}),db.school.count({where:scope}),db.department.count({where:scope}),db.programme.count({where:scope}),db.academicTerm.count({where:scope}),db.cohort.count({where:scope}),db.section.count({where:{cohort:scope}}),db.room.count({where:scope}),db.regulation.count({where:scope}),db.courseDefinition.count({where:scope}),db.curriculumCourse.count({where:scope}),db.office.count({where:scope}),db.policy.count({where:scope}),db.policyRevision.count({where:{policy:scope}}),db.sitePage.count({where:scope}),db.facility.count({where:scope}),db.programmeAdmission.count({where:scope}),db.feeScheduleItem.count({where:{admission:scope}}),db.contentAudit.count({where:scope}),db.course.count(),db.exam.count()]),
      db.notice.groupBy({where:scope,by:["status","audienceKind"],_count:{_all:true}}),
      db.calendarEvent.groupBy({where:scope,by:["status","audienceKind"],_count:{_all:true}}),
      db.personProfile.groupBy({where:scope,by:["status"],_count:{_all:true}}),
      db.membership.groupBy({where:scope,by:["role","status"],_count:{_all:true}}),getReadingCatalogue(),
    ]);
    const labels=["institutions","schools","departments","programmes","terms","cohorts","sections","rooms","regulations","courses","curriculumPlacements","offices","policies","policyRevisions","standingPages","facilities","admissionSchedules","feeScheduleItems","contentAuditEntries","legacyPlannerCourses","legacyPlannerExams"];
    const now=new Date();
    const [activeCourses,accountCount,visiblePublicNotices,scheduledPublicNotices]=await Promise.all([
      db.courseDefinition.count({where:{...scope,status:"active"}}),db.user.count({where:{memberships:{some:scope}}}),
      db.notice.count({where:{...scope,status:"published",audienceKind:"public",publishAt:{lte:now}}}),db.notice.count({where:{...scope,status:"published",audienceKind:"public",publishAt:{gt:now}}}),
    ]);
    report.database={...Object.fromEntries(labels.map((label,i)=>[label,counts[i]])),activeCourses,universityAccounts:accountCount,visiblePublicNoticesIncludingArchive:visiblePublicNotices,scheduledPublicNotices,noticeStates,calendarStates,publicProfileStates:profiles,memberships,readingTitles:readings.books.length,coursesWithReadings:readings.courseCount};
  }
  console.log(JSON.stringify(report,null,2));
}
main().catch(()=>{console.error("Inventory failed. Check local connectivity and validated fixtures; no record values printed.");process.exitCode=1;}).finally(async()=>{if(process.argv.includes("--database"))await getDatabase().$disconnect();});
