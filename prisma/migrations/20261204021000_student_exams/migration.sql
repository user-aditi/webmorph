-- CreateTable
CREATE TABLE "StudentExam" (
    "id" TEXT NOT NULL,
    "offeringId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "durationMinute" INTEGER NOT NULL,
    "room" TEXT NOT NULL,
    "origin" TEXT NOT NULL DEFAULT 'project_authored',

    CONSTRAINT "StudentExam_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudentExam_offeringId_startsAt_idx" ON "StudentExam"("offeringId", "startsAt");

-- AddForeignKey
ALTER TABLE "StudentExam" ADD CONSTRAINT "StudentExam_offeringId_fkey" FOREIGN KEY ("offeringId") REFERENCES "PortalOffering"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

