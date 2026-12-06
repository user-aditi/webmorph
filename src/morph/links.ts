// Deep links into a subject page, so a pending assignment opens its tab and row instead of the subject's first tab.
export type SubjectTab = "syllabus" | "books" | "outcomes" | "marks" | "assignments" | "updates";
export const subjectHref = (offeringId: string, tab?: SubjectTab) => `/portal/student/courses/${offeringId}${tab ? `?tab=${tab}` : ""}`;
export const assignmentHref = (offeringId: string, assignmentId: string) => `${subjectHref(offeringId, "assignments")}#assignment-${assignmentId}`;
