import { z } from "zod";
import { Prisma } from "../generated/prisma/client";
import { getDatabase } from "../services/database";
import { HttpError } from "../services/http";
import { decodeSlots, encodeSlots } from "../morph/slots";
import type { WorkMember } from "./portal-work-queries";

/**
 * Saved views (document 32 D1): a composed view kept by name so it opens the same way on any device. Each row
 * holds the request text and the encoded slots, never records, and belongs to one student membership. Every read
 * and write is scoped to the signed-in student's own membership; another student's id is simply not found.
 */
export const SAVED_VIEW_LIMIT = 12;
const select = { id: true, name: true, query: true, slots: true, updatedAt: true } as const;
const name = z.string().trim().min(1).max(40);
export const saveViewSchema = z.strictObject({ name, query: z.string().trim().min(1).max(300), slots: z.string().min(1).max(1200) });
export const renameViewSchema = z.strictObject({ id: z.string().min(1).max(40), name });
export const deleteViewSchema = z.strictObject({ id: z.string().min(1).max(40) });

function owner(member: WorkMember) {
  if (member.role !== "student" || member.status !== "active") throw new HttpError("FORBIDDEN", 403);
  return member.id;
}

export type SavedView = { id: string; name: string; query: string; href: string | null; updatedAt: Date };
/** The link that opens a saved view, or null when its slots no longer match the catalog (the view says so). */
export const savedViewHref = (query: string, slots: string) => {
  const valid = decodeSlots(slots);
  return valid ? `/portal/student/morph?${new URLSearchParams({ q: query, s: encodeSlots(valid) })}` : null;
};

export async function listSavedViews(member: WorkMember): Promise<SavedView[]> {
  const rows = await getDatabase().savedView.findMany({ where: { studentMembershipId: owner(member) }, select, orderBy: { updatedAt: "desc" }, take: SAVED_VIEW_LIMIT });
  return rows.map((r) => ({ id: r.id, name: r.name, query: r.query, href: savedViewHref(r.query, r.slots), updatedAt: r.updatedAt }));
}

/** Saves (or, under an existing name, updates) a view. The slots must decode against today's catalog. */
export async function saveView(member: WorkMember, input: unknown) {
  const studentMembershipId = owner(member);
  const data = saveViewSchema.parse(input);
  const slots = decodeSlots(data.slots);
  if (!slots) throw new HttpError("INVALID_VIEW", 400);
  const db = getDatabase();
  const existing = await db.savedView.findUnique({ where: { studentMembershipId_name: { studentMembershipId, name: data.name } }, select: { id: true } });
  if (!existing && (await db.savedView.count({ where: { studentMembershipId } })) >= SAVED_VIEW_LIMIT) throw new HttpError("TOO_MANY_VIEWS", 409);
  return db.savedView.upsert({
    where: { studentMembershipId_name: { studentMembershipId, name: data.name } },
    create: { studentMembershipId, name: data.name, query: data.query, slots: encodeSlots(slots) },
    update: { query: data.query, slots: encodeSlots(slots) },
    select,
  });
}

export async function renameView(member: WorkMember, input: unknown) {
  const studentMembershipId = owner(member);
  const { id, name: next } = renameViewSchema.parse(input);
  try {
    const result = await getDatabase().savedView.updateMany({ where: { id, studentMembershipId }, data: { name: next } });
    if (!result.count) throw new HttpError("NOT_FOUND", 404);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new HttpError("NAME_TAKEN", 409);
    throw error;
  }
}

export async function deleteView(member: WorkMember, input: unknown) {
  const { id } = deleteViewSchema.parse(input);
  const result = await getDatabase().savedView.deleteMany({ where: { id, studentMembershipId: owner(member) } });
  if (!result.count) throw new HttpError("NOT_FOUND", 404);
}
