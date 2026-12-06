-- CreateTable
CREATE TABLE "StudentClassSession" (
    "id" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "durationMinute" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "room" TEXT NOT NULL,
    "policyVersion" INTEGER NOT NULL DEFAULT 2,
    "origin" TEXT NOT NULL DEFAULT 'project_authored',

    CONSTRAINT "StudentClassSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentAttendanceMark" (
    "sessionId" TEXT NOT NULL,
    "studentMembershipId" TEXT NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "StudentAttendanceMark_pkey" PRIMARY KEY ("sessionId","studentMembershipId")
);

-- CreateTable
CREATE TABLE "StudentResult" (
    "id" TEXT NOT NULL,
    "studentMembershipId" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "marks" INTEGER,
    "maximum" INTEGER NOT NULL DEFAULT 100,
    "credits" INTEGER NOT NULL,
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL,
    "releasedOn" TIMESTAMP(3),
    "policyVersion" TEXT NOT NULL DEFAULT 'demo-grade-2026-v1',
    "origin" TEXT NOT NULL DEFAULT 'project_authored',

    CONSTRAINT "StudentResult_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentClassSession_offeringId_startsAt_idx" ON "StudentClassSession"("offeringId", "startsAt");

-- CreateIndex
CREATE INDEX "StudentAttendanceMark_studentMembershipId_idx" ON "StudentAttendanceMark"("studentMembershipId");

-- CreateIndex
CREATE INDEX "StudentResult_studentMembershipId_status_idx" ON "StudentResult"("studentMembershipId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StudentResult_studentMembershipId_offeringId_attempt_key" ON "StudentResult"("studentMembershipId", "offeringId", "attempt");

-- AddForeignKey
ALTER TABLE "StudentClassSession" ADD CONSTRAINT "StudentClassSession_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "PortalOffering"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAttendanceMark" ADD CONSTRAINT "StudentAttendanceMark_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "StudentClassSession"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentAttendanceMark" ADD CONSTRAINT "StudentAttendanceMark_studentMembershipId_fkey" FOREIGN KEY ("studentMembershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentResult" ADD CONSTRAINT "StudentResult_studentMembershipId_fkey" FOREIGN KEY ("studentMembershipId") REFERENCES "Membership"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentResult" ADD CONSTRAINT "StudentResult_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "PortalOffering"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

