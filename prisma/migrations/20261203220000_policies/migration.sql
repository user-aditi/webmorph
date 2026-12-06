-- CreateEnum
CREATE TYPE "PolicyKind" AS ENUM ('policy', 'procedure');

-- CreateTable
CREATE TABLE "Policy" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "PolicyKind" NOT NULL,
    "summary" TEXT NOT NULL,
    "appliesTo" TEXT NOT NULL,
    "officeId" TEXT NOT NULL,
    "status" "ContentStatus" NOT NULL,
    "retiredOn" DATE,
    "retiredNote" TEXT,

    CONSTRAINT "Policy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PolicyRevision" (
    "id" TEXT NOT NULL,
    "policyId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "ContentStatus" NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "approvedBy" TEXT NOT NULL,
    "approvedOn" DATE NOT NULL,
    "changeNote" TEXT NOT NULL,
    "sections" JSONB NOT NULL,
    "contentHash" TEXT NOT NULL,

    CONSTRAINT "PolicyRevision_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Policy_institutionId_slug_key" ON "Policy"("institutionId", "slug");

-- CreateIndex
CREATE INDEX "PolicyRevision_policyId_status_effectiveFrom_idx" ON "PolicyRevision"("policyId", "status", "effectiveFrom");

-- CreateIndex
CREATE UNIQUE INDEX "PolicyRevision_policyId_version_key" ON "PolicyRevision"("policyId", "version");

-- AddForeignKey
ALTER TABLE "Policy" ADD CONSTRAINT "Policy_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Policy" ADD CONSTRAINT "Policy_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PolicyRevision" ADD CONSTRAINT "PolicyRevision_policyId_fkey" FOREIGN KEY ("policyId") REFERENCES "Policy"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

