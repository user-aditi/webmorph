-- W-088 · Saved views (document 32 D1). Additive: one new table owned by the student membership.
CREATE TABLE "SavedView" (
    "id" TEXT NOT NULL,
    "studentMembershipId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "query" TEXT NOT NULL,
    "slots" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SavedView_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "SavedView_studentMembershipId_name_key" ON "SavedView"("studentMembershipId", "name");
CREATE INDEX "SavedView_studentMembershipId_updatedAt_idx" ON "SavedView"("studentMembershipId", "updatedAt");

ALTER TABLE "SavedView" ADD CONSTRAINT "SavedView_studentMembershipId_fkey" FOREIGN KEY ("studentMembershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;
