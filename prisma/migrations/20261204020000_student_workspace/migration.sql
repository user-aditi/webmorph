-- CreateTable
CREATE TABLE "StudentCareerProfile" (
    "studentMembershipId" TEXT NOT NULL,
    "skills" TEXT[],
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentCareerProfile_pkey" PRIMARY KEY ("studentMembershipId")
);

-- CreateTable
CREATE TABLE "StudentCareerApplication" (
    "id" TEXT NOT NULL,
    "studentMembershipId" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'applied',
    "appliedOn" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "creationKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StudentCareerApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentFile" (
    "id" TEXT NOT NULL,
    "studentMembershipId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recordKey" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "bytes" BYTEA NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudentFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentAssignment" (
    "id" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "dueOn" TEXT NOT NULL,
    "maxMarks" INTEGER NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'project_authored',

    CONSTRAINT "StudentAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentSubjectRecord" (
    "studentMembershipId" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "marks" JSONB NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'project_authored',

    CONSTRAINT "StudentSubjectRecord_pkey" PRIMARY KEY ("studentMembershipId","offeringId")
);

-- CreateTable
CREATE TABLE "StudentTimetableSlot" (
    "id" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "weekday" INTEGER NOT NULL,
    "startMinute" INTEGER NOT NULL,
    "durationMinute" INTEGER NOT NULL,
    "room" TEXT NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'project_authored',

    CONSTRAINT "StudentTimetableSlot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentFeeLine" (
    "id" TEXT NOT NULL,
    "studentMembershipId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "termName" TEXT NOT NULL,
    "head" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "paidPaise" INTEGER NOT NULL,
    "dueOn" TEXT NOT NULL,
    "paidOn" TEXT,
    "reference" TEXT,
    "origin" TEXT NOT NULL DEFAULT 'project_authored',

    CONSTRAINT "StudentFeeLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentCareerApplication_studentMembershipId_createdAt_idx" ON "StudentCareerApplication"("studentMembershipId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "StudentCareerApplication_studentMembershipId_creationKey_key" ON "StudentCareerApplication"("studentMembershipId", "creationKey");

-- CreateIndex
CREATE UNIQUE INDEX "StudentFile_studentMembershipId_kind_recordKey_key" ON "StudentFile"("studentMembershipId", "kind", "recordKey");

-- CreateIndex
CREATE INDEX "StudentAssignment_offeringId_dueOn_idx" ON "StudentAssignment"("offeringId", "dueOn");

-- CreateIndex
CREATE INDEX "StudentTimetableSlot_offeringId_weekday_idx" ON "StudentTimetableSlot"("offeringId", "weekday");

-- CreateIndex
CREATE INDEX "StudentFeeLine_studentMembershipId_termId_idx" ON "StudentFeeLine"("studentMembershipId", "termId");

-- AddForeignKey
ALTER TABLE "StudentCareerProfile" ADD CONSTRAINT "StudentCareerProfile_studentMembershipId_fkey" FOREIGN KEY ("studentMembershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentCareerApplication" ADD CONSTRAINT "StudentCareerApplication_studentMembershipId_fkey" FOREIGN KEY ("studentMembershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentFile" ADD CONSTRAINT "StudentFile_studentMembershipId_fkey" FOREIGN KEY ("studentMembershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAssignment" ADD CONSTRAINT "StudentAssignment_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "PortalOffering"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentSubjectRecord" ADD CONSTRAINT "StudentSubjectRecord_studentMembershipId_fkey" FOREIGN KEY ("studentMembershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentSubjectRecord" ADD CONSTRAINT "StudentSubjectRecord_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "PortalOffering"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTimetableSlot" ADD CONSTRAINT "StudentTimetableSlot_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "PortalOffering"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentFeeLine" ADD CONSTRAINT "StudentFeeLine_studentMembershipId_fkey" FOREIGN KEY ("studentMembershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

