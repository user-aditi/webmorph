-- CreateEnum
CREATE TYPE "ContentSource" AS ENUM ('fixture', 'portal');

-- AlterTable
ALTER TABLE "CalendarEvent" ADD COLUMN     "source" "ContentSource" NOT NULL DEFAULT 'fixture';

-- AlterTable
ALTER TABLE "Notice" ADD COLUMN     "source" "ContentSource" NOT NULL DEFAULT 'fixture',
ALTER COLUMN "reference" DROP NOT NULL;

-- AlterTable
ALTER TABLE "Policy" ADD COLUMN     "source" "ContentSource" NOT NULL DEFAULT 'fixture';

-- AlterTable
ALTER TABLE "PolicyRevision" ADD COLUMN     "source" "ContentSource" NOT NULL DEFAULT 'fixture';

-- CreateTable
CREATE TABLE "ContentAudit" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "membershipId" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "fromStatus" TEXT,
    "toStatus" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ContentAudit_institutionId_entity_entityId_createdAt_idx" ON "ContentAudit"("institutionId", "entity", "entityId", "createdAt");

-- CreateIndex
CREATE INDEX "ContentAudit_institutionId_createdAt_idx" ON "ContentAudit"("institutionId", "createdAt");

