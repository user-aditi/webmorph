import { getDatabase } from "../services/database";
import type { MembershipFilters } from "../contracts/access";
import type { Prisma } from "../generated/prisma/client";

export function getCurrentTerm(institutionId: string) {
  return getDatabase().academicTerm.findFirst({ where: { institutionId, status: "active" }, select: { id: true, name: true, startsOn: true, endsOn: true } });
}

/** Stable, cursor-paginated membership list for one institution. */
export async function listMemberships(institutionId: string, after: string | null, pageSize = 25,filters:MembershipFilters={}) {
  const scope:Prisma.MembershipWhereInput={institutionId,...(filters.role?{role:filters.role}:{}),...(filters.status?{status:filters.status}:{}),...(filters.q?{OR:[{user:{name:{contains:filters.q,mode:"insensitive"}}},{profile:{universityNumber:{contains:filters.q,mode:"insensitive"}}}]}:{})};
  const db=getDatabase();
  const [rows,total] = await Promise.all([db.membership.findMany({
    where: { ...scope, ...(after ? { id: { gt: after } } : {}) }, orderBy: { id: "asc" }, take: pageSize + 1,
    select: { id: true, role: true, status: true, revision: true, user: { select: { name: true } },
      profile: { select: { universityNumber: true, title: true, department: { select: { code: true } } } } },
  }),db.membership.count({where:scope})]);
  return { items: rows.slice(0, pageSize), next: rows.length > pageSize ? rows[pageSize - 1].id : null,total };
}

export async function countMemberships(institutionId: string) {
  const rows = await getDatabase().membership.groupBy({ by: ["role", "status"], where: { institutionId }, _count: { _all: true } });
  return rows.map((r) => ({ role: r.role, status: r.status, count: r._count._all }));
}

export async function listRecentAccessAudit(institutionId: string, take = 15) {
  const db = getDatabase();
  const memberships = await db.membership.findMany({ where: { institutionId }, select: { id: true, role: true, user: { select: { name: true } } } });
  const byId = new Map(memberships.map((m) => [m.id, m]));
  // Role selection is per-session activity; administrators review issued/changed/revoked access.
  const rows = await db.accessAudit.findMany({ where: { membershipId: { in: [...byId.keys()] }, action: { not: "membership.selected" } }, orderBy: { createdAt: "desc" }, take,
    select: { id: true, action: true, createdAt: true, membershipId: true } });
  return rows.map((r) => ({ ...r, person: byId.get(r.membershipId)?.user.name ?? "Unknown", role: byId.get(r.membershipId)?.role ?? null }));
}
