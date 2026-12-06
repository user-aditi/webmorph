import { z } from "zod";
export const universityRoleSchema=z.enum(["student","faculty","staff","admin"]);
export type UniversityRole=z.infer<typeof universityRoleSchema>;
export const capabilitySchema=z.enum(["memberships.read","academic.setup","content.publish","services.review","accounts.manage"]);
export type UniversityCapability=z.infer<typeof capabilitySchema>;
export const switchMembershipSchema=z.strictObject({membershipId:z.string().min(1).max(100)});
export const membershipFiltersSchema=z.strictObject({q:z.string().trim().max(80).optional(),role:universityRoleSchema.optional(),status:z.enum(["active","suspended","revoked"]).optional()});
export type MembershipFilters=z.infer<typeof membershipFiltersSchema>;
export const roleLabels:Record<UniversityRole,string>={student:"Student",faculty:"Faculty",staff:"Staff",admin:"Administrator"};
export function safePortalReturn(value:unknown):string {
  if(typeof value!=="string"||value.length>240)return "/portal";
  if(/^\/portal(?:\/personal|\/student(?:\/(?:planner|workspace|academics|subjects|timetable|pyqs(?:\/[a-zA-Z0-9_-]{1,40})?|attendance|results|exams|placements|services|resources|profile|campus|fees|morph|requests(?:\/[A-Za-z0-9_-]{1,100})?|courses\/[A-Za-z0-9_-]{1,100}))?)?$/.test(value))return value;
  // Signed-in reference pages (same origin, fixed prefixes, no query) are also safe return targets.
  return /^\/(?:policies|notices|calendar|campus|contact|help|library|disclosures|academics\/courses)(?:\/[a-z0-9-]{1,80})?$/.test(value)?value:"/portal";
}
type ScopeGrant={capability:string;departmentId:string|null};
export function hasCapability(grants:ScopeGrant[],capability:UniversityCapability,departmentId?:string) {
  return grants.some(g=>g.capability===capability && (g.departmentId===null || Boolean(departmentId && g.departmentId===departmentId)));
}
export const capabilityLabels:Record<UniversityCapability,string>={
  "memberships.read":"View university memberships","academic.setup":"Manage academic structure",
  "content.publish":"Publish university content","services.review":"Review student service requests","accounts.manage":"Manage fee accounts",
};
