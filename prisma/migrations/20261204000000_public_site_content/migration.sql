-- CreateEnum
CREATE TYPE "FacilityKind" AS ENUM ('academic', 'residential', 'services', 'health', 'sports', 'transport');

-- CreateEnum
CREATE TYPE "FeeBasis" AS ENUM ('year', 'semester', 'once');

-- CreateTable
CREATE TABLE "SitePage" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "sections" JSONB NOT NULL,
    "searchText" TEXT NOT NULL,
    "officeId" TEXT,
    "status" "ContentStatus" NOT NULL,
    "updatedOn" DATE NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "contentHash" TEXT NOT NULL,

    CONSTRAINT "SitePage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PersonProfile" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "designation" TEXT NOT NULL,
    "isHead" BOOLEAN NOT NULL DEFAULT false,
    "departmentId" TEXT,
    "officeId" TEXT,
    "qualifications" TEXT[],
    "researchAreas" TEXT[],
    "courseIds" TEXT[],
    "location" TEXT NOT NULL,
    "officeHours" TEXT NOT NULL,
    "bio" TEXT NOT NULL,
    "status" "ContentStatus" NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "contentHash" TEXT NOT NULL,

    CONSTRAINT "PersonProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Facility" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "FacilityKind" NOT NULL,
    "officeId" TEXT NOT NULL,
    "policySlug" TEXT,
    "location" TEXT NOT NULL,
    "hours" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "details" TEXT[],
    "status" "ContentStatus" NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "contentHash" TEXT NOT NULL,

    CONSTRAINT "Facility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProgrammeAdmission" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "intakeYear" INTEGER NOT NULL,
    "academicYear" TEXT NOT NULL,
    "eligibility" TEXT NOT NULL,
    "selection" TEXT NOT NULL,
    "status" "ContentStatus" NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "contentHash" TEXT NOT NULL,

    CONSTRAINT "ProgrammeAdmission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeScheduleItem" (
    "id" TEXT NOT NULL,
    "admissionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "head" TEXT NOT NULL,
    "amountPaise" INTEGER NOT NULL,
    "basis" "FeeBasis" NOT NULL,

    CONSTRAINT "FeeScheduleItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SitePage_institutionId_slug_key" ON "SitePage"("institutionId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "PersonProfile_institutionId_slug_key" ON "PersonProfile"("institutionId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Facility_institutionId_slug_key" ON "Facility"("institutionId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "ProgrammeAdmission_programmeId_intakeYear_key" ON "ProgrammeAdmission"("programmeId", "intakeYear");

-- CreateIndex
CREATE UNIQUE INDEX "FeeScheduleItem_admissionId_position_key" ON "FeeScheduleItem"("admissionId", "position");

-- AddForeignKey
ALTER TABLE "SitePage" ADD CONSTRAINT "SitePage_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SitePage" ADD CONSTRAINT "SitePage_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonProfile" ADD CONSTRAINT "PersonProfile_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonProfile" ADD CONSTRAINT "PersonProfile_departmentId_institutionId_fkey" FOREIGN KEY ("departmentId", "institutionId") REFERENCES "Department"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonProfile" ADD CONSTRAINT "PersonProfile_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Facility" ADD CONSTRAINT "Facility_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Facility" ADD CONSTRAINT "Facility_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgrammeAdmission" ADD CONSTRAINT "ProgrammeAdmission_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProgrammeAdmission" ADD CONSTRAINT "ProgrammeAdmission_programmeId_institutionId_fkey" FOREIGN KEY ("programmeId", "institutionId") REFERENCES "Programme"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeeScheduleItem" ADD CONSTRAINT "FeeScheduleItem_admissionId_fkey" FOREIGN KEY ("admissionId") REFERENCES "ProgrammeAdmission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

