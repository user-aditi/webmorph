-- CreateTable
CREATE TABLE "PortalOffering" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "cohortId" TEXT NOT NULL,
    "facultyMembershipId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "origin" TEXT NOT NULL DEFAULT 'portal',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PortalOffering_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortalEnrollment" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "studentMembershipId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PortalEnrollment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortalCourseUpdate" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "authorMembershipId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PortalCourseUpdate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortalRequest" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "studentMembershipId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "policyRevisionId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "details" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'submitted',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PortalRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortalRequestMessage" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "authorMembershipId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PortalRequestMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortalCharge" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "studentMembershipId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "dueOn" DATE NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'posted',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reversedAt" TIMESTAMP(3),
    "reversalReason" TEXT,

    CONSTRAINT "PortalCharge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PortalWorkAudit" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "actorMembershipId" TEXT NOT NULL,
    "operationId" TEXT NOT NULL,
    "inputHash" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PortalWorkAudit_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PortalOffering_facultyMembershipId_status_idx" ON "PortalOffering"("facultyMembershipId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "PortalOffering_id_institutionId_key" ON "PortalOffering"("id", "institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "PortalOffering_institutionId_courseId_termId_cohortId_key" ON "PortalOffering"("institutionId", "courseId", "termId", "cohortId");

-- CreateIndex
CREATE INDEX "PortalEnrollment_studentMembershipId_idx" ON "PortalEnrollment"("studentMembershipId");

-- CreateIndex
CREATE UNIQUE INDEX "PortalEnrollment_offeringId_studentMembershipId_key" ON "PortalEnrollment"("offeringId", "studentMembershipId");

-- CreateIndex
CREATE INDEX "PortalCourseUpdate_offeringId_createdAt_idx" ON "PortalCourseUpdate"("offeringId", "createdAt");

-- CreateIndex
CREATE INDEX "PortalRequest_institutionId_status_createdAt_idx" ON "PortalRequest"("institutionId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "PortalRequest_studentMembershipId_idx" ON "PortalRequest"("studentMembershipId");

-- CreateIndex
CREATE UNIQUE INDEX "PortalRequest_id_institutionId_key" ON "PortalRequest"("id", "institutionId");

-- CreateIndex
CREATE INDEX "PortalRequestMessage_requestId_createdAt_idx" ON "PortalRequestMessage"("requestId", "createdAt");

-- CreateIndex
CREATE INDEX "PortalCharge_institutionId_status_createdAt_idx" ON "PortalCharge"("institutionId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "PortalCharge_studentMembershipId_idx" ON "PortalCharge"("studentMembershipId");

-- CreateIndex
CREATE UNIQUE INDEX "PortalWorkAudit_operationId_key" ON "PortalWorkAudit"("operationId");

-- CreateIndex
CREATE INDEX "PortalWorkAudit_institutionId_createdAt_idx" ON "PortalWorkAudit"("institutionId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "AcademicTerm_id_institutionId_key" ON "AcademicTerm"("id", "institutionId");

-- AddForeignKey
ALTER TABLE "PortalOffering" ADD CONSTRAINT "PortalOffering_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalOffering" ADD CONSTRAINT "PortalOffering_courseId_institutionId_fkey" FOREIGN KEY ("courseId", "institutionId") REFERENCES "CourseDefinition"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalOffering" ADD CONSTRAINT "PortalOffering_termId_institutionId_fkey" FOREIGN KEY ("termId", "institutionId") REFERENCES "AcademicTerm"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalOffering" ADD CONSTRAINT "PortalOffering_cohortId_institutionId_fkey" FOREIGN KEY ("cohortId", "institutionId") REFERENCES "Cohort"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalOffering" ADD CONSTRAINT "PortalOffering_facultyMembershipId_institutionId_fkey" FOREIGN KEY ("facultyMembershipId", "institutionId") REFERENCES "Membership"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalEnrollment" ADD CONSTRAINT "PortalEnrollment_offeringId_institutionId_fkey" FOREIGN KEY ("offeringId", "institutionId") REFERENCES "PortalOffering"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalEnrollment" ADD CONSTRAINT "PortalEnrollment_studentMembershipId_institutionId_fkey" FOREIGN KEY ("studentMembershipId", "institutionId") REFERENCES "Membership"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalCourseUpdate" ADD CONSTRAINT "PortalCourseUpdate_offeringId_institutionId_fkey" FOREIGN KEY ("offeringId", "institutionId") REFERENCES "PortalOffering"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalCourseUpdate" ADD CONSTRAINT "PortalCourseUpdate_authorMembershipId_institutionId_fkey" FOREIGN KEY ("authorMembershipId", "institutionId") REFERENCES "Membership"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalRequest" ADD CONSTRAINT "PortalRequest_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalRequest" ADD CONSTRAINT "PortalRequest_studentMembershipId_institutionId_fkey" FOREIGN KEY ("studentMembershipId", "institutionId") REFERENCES "Membership"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalRequest" ADD CONSTRAINT "PortalRequest_departmentId_institutionId_fkey" FOREIGN KEY ("departmentId", "institutionId") REFERENCES "Department"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalRequest" ADD CONSTRAINT "PortalRequest_policyRevisionId_fkey" FOREIGN KEY ("policyRevisionId") REFERENCES "PolicyRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalRequestMessage" ADD CONSTRAINT "PortalRequestMessage_requestId_institutionId_fkey" FOREIGN KEY ("requestId", "institutionId") REFERENCES "PortalRequest"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalRequestMessage" ADD CONSTRAINT "PortalRequestMessage_authorMembershipId_institutionId_fkey" FOREIGN KEY ("authorMembershipId", "institutionId") REFERENCES "Membership"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalCharge" ADD CONSTRAINT "PortalCharge_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalCharge" ADD CONSTRAINT "PortalCharge_studentMembershipId_institutionId_fkey" FOREIGN KEY ("studentMembershipId", "institutionId") REFERENCES "Membership"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalCharge" ADD CONSTRAINT "PortalCharge_departmentId_institutionId_fkey" FOREIGN KEY ("departmentId", "institutionId") REFERENCES "Department"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PortalWorkAudit" ADD CONSTRAINT "PortalWorkAudit_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Domain state and integer-money bounds are also enforced at the storage boundary.
ALTER TABLE "PortalOffering" ADD CONSTRAINT "PortalOffering_state_check" CHECK ("status" IN ('active','archived') AND "revision" > 0);
ALTER TABLE "PortalRequest" ADD CONSTRAINT "PortalRequest_state_check" CHECK ("kind" IN ('transcript','bonafide','leave') AND "status" IN ('submitted','in_review','needs_information','resolved','rejected','withdrawn') AND "revision" > 0);
ALTER TABLE "PortalCharge" ADD CONSTRAINT "PortalCharge_money_check" CHECK ("amountPaise" BETWEEN 1 AND 1000000000 AND "revision" > 0);
ALTER TABLE "PortalCharge" ADD CONSTRAINT "PortalCharge_reversal_check" CHECK (("status" = 'posted' AND "reversedAt" IS NULL AND "reversalReason" IS NULL) OR ("status" = 'reversed' AND "reversedAt" IS NOT NULL AND "reversalReason" IS NOT NULL));
