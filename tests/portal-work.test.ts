import {describe,it,expect} from "vitest";
import {allowedRequestTransition,canReviewRequest,canWorkDepartment,formatCharge,isoDate,portalActionSchema,rupeesToPaise} from "../src/contracts/portal-work";
import {safePortalReturn,membershipFiltersSchema} from "../src/contracts/access";

describe("role workspace contracts",()=>{
  it("keeps paise exact and rejects exponent, negative, fractional-paise and over-limit amounts",()=>{
    expect(rupeesToPaise("499.95")).toBe(49995);expect(rupeesToPaise("0.01")).toBe(1);expect(rupeesToPaise("12.5")).toBe(1250);expect(formatCharge(49995)).toContain("499.95");
    for(const value of ["0","-5","1e3","1.234","10000000.01","NaN","Infinity"])expect(()=>rupeesToPaise(value),value).toThrow();
  });
  it("rejects dates normalized into another month",()=>{expect(isoDate.safeParse("2028-02-29").success).toBe(true);for(const date of ["2026-02-29","2026-04-31","2026-13-01","04/12/2026"])expect(isoDate.safeParse(date).success).toBe(false);});
  it("requires review before an outcome and never reopens a terminal request",()=>{
    expect(allowedRequestTransition("submitted","in_review","staff")).toBe(true);expect(allowedRequestTransition("submitted","resolved","staff")).toBe(false);expect(allowedRequestTransition("in_review","needs_information","staff")).toBe(true);
    for(const from of ["resolved","rejected","withdrawn"])for(const actor of ["staff","student"] as const)expect(allowedRequestTransition(from,"submitted",actor)).toBe(false);
    expect(allowedRequestTransition("needs_information","withdrawn","student")).toBe(true);expect(allowedRequestTransition("in_review","resolved","student")).toBe(false);
  });
  it("limits department service reviewers to leave within their department",()=>{
    const grants=[{capability:"services.review",departmentId:"cse"}];
    expect(canReviewRequest(grants,"cse","leave")).toBe(true);expect(canReviewRequest(grants,"mgt","leave")).toBe(false);expect(canReviewRequest(grants,"cse","transcript")).toBe(false);
    expect(canReviewRequest([{capability:"services.review",departmentId:null}],"mgt","transcript")).toBe(true);expect(canWorkDepartment(grants,"accounts.manage","cse")).toBe(false);
  });
  it("rejects extra identity/permission fields and duplicate enrolment selections",()=>{
    const value={action:"offering.create",operationId:"dc293bb5-077a-4e78-9157-9791dcf10404",courseId:"c",termId:"t",cohortId:"h",facultyMembershipId:"f",studentIds:["s"]};
    expect(portalActionSchema.safeParse(value).success).toBe(true);expect(portalActionSchema.safeParse({...value,userId:"other"}).success).toBe(false);expect(portalActionSchema.safeParse({...value,studentIds:["s","s"]}).success).toBe(false);expect(portalActionSchema.safeParse({...value,studentIds:[]}).success).toBe(false);
  });
  it("allows known deep returns while rejecting external, encoded and traversal paths",()=>{
    for(const path of ["/portal/student/planner","/portal/student/requests/request-1","/portal/student/fees","/portal/student/courses/course-1"])expect(safePortalReturn(path)).toBe(path);
    for(const path of ["//evil.test/portal","/portal/student/requests/../admin","/portal/student/%2fadmin","/portal/staff/accounts?next=evil","/portal/admin/password-reset"])expect(safePortalReturn(path)).toBe("/portal");
    expect(membershipFiltersSchema.safeParse({role:"root"}).success).toBe(false);expect(membershipFiltersSchema.safeParse({q:"x".repeat(81)}).success).toBe(false);
  });
});
