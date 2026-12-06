-- CreateEnum
CREATE TYPE "TermParity" AS ENUM ('odd', 'even');

-- CreateEnum
CREATE TYPE "ProgrammeLevel" AS ENUM ('undergraduate', 'postgraduate', 'doctoral');

-- CreateEnum
CREATE TYPE "RoomKind" AS ENUM ('classroom', 'lecture_hall', 'laboratory', 'seminar_room', 'auditorium');

-- CreateEnum
CREATE TYPE "CourseKind" AS ENUM ('theory', 'integrated', 'laboratory', 'project', 'seminar', 'audit');

-- AlterTable
ALTER TABLE "AcademicTerm" ADD COLUMN     "academicYear" INTEGER NOT NULL DEFAULT 2026,
ADD COLUMN     "parity" "TermParity" NOT NULL DEFAULT 'odd';

-- AlterTable
ALTER TABLE "Cohort" ADD COLUMN     "regulationId" TEXT;

-- AlterTable
ALTER TABLE "Department" ADD COLUMN     "schoolId" TEXT;

-- AlterTable
ALTER TABLE "Programme" ADD COLUMN     "annualIntake" INTEGER NOT NULL DEFAULT 60,
ADD COLUMN     "durationSemesters" INTEGER NOT NULL DEFAULT 8,
ADD COLUMN     "level" "ProgrammeLevel" NOT NULL DEFAULT 'undergraduate',
ADD COLUMN     "shortName" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "School" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "School_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Campus" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,

    CONSTRAINT "Campus_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "campusId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "building" TEXT NOT NULL,
    "floor" INTEGER NOT NULL,
    "kind" "RoomKind" NOT NULL,
    "capacity" INTEGER NOT NULL,
    "departmentId" TEXT,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Regulation" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "firstIntakeYear" INTEGER NOT NULL,
    "totalCredits" INTEGER NOT NULL,

    CONSTRAINT "Regulation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseDefinition" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "lectureHours" INTEGER NOT NULL,
    "tutorialHours" INTEGER NOT NULL,
    "practicalHours" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "kind" "CourseKind" NOT NULL,
    "description" TEXT NOT NULL,
    "units" JSONB NOT NULL,
    "experiments" TEXT[],
    "outcomes" TEXT[],
    "textbooks" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "contentHash" TEXT NOT NULL,
    "legacyCourseId" TEXT,

    CONSTRAINT "CourseDefinition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoursePrerequisite" (
    "courseId" TEXT NOT NULL,
    "requiredCourseId" TEXT NOT NULL,

    CONSTRAINT "CoursePrerequisite_pkey" PRIMARY KEY ("courseId","requiredCourseId")
);

-- CreateTable
CREATE TABLE "CurriculumCourse" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "regulationId" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "semester" INTEGER NOT NULL,
    "electiveGroup" TEXT,
    "electiveGroupName" TEXT,

    CONSTRAINT "CurriculumCourse_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Section" (
    "id" TEXT NOT NULL,
    "cohortId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL,

    CONSTRAINT "Section_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "School_id_institutionId_key" ON "School"("id", "institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "School_institutionId_code_key" ON "School"("institutionId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Campus_id_institutionId_key" ON "Campus"("id", "institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "Room_institutionId_code_key" ON "Room"("institutionId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Regulation_id_institutionId_key" ON "Regulation"("id", "institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "Regulation_programmeId_code_key" ON "Regulation"("programmeId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "CourseDefinition_legacyCourseId_key" ON "CourseDefinition"("legacyCourseId");

-- CreateIndex
CREATE UNIQUE INDEX "CourseDefinition_id_institutionId_key" ON "CourseDefinition"("id", "institutionId");

-- CreateIndex
CREATE UNIQUE INDEX "CourseDefinition_institutionId_code_key" ON "CourseDefinition"("institutionId", "code");

-- CreateIndex
CREATE INDEX "CurriculumCourse_regulationId_semester_idx" ON "CurriculumCourse"("regulationId", "semester");

-- CreateIndex
CREATE UNIQUE INDEX "CurriculumCourse_regulationId_courseId_key" ON "CurriculumCourse"("regulationId", "courseId");

-- CreateIndex
CREATE UNIQUE INDEX "Section_cohortId_code_key" ON "Section"("cohortId", "code");

-- AddForeignKey
ALTER TABLE "School" ADD CONSTRAINT "School_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Campus" ADD CONSTRAINT "Campus_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_campusId_institutionId_fkey" FOREIGN KEY ("campusId", "institutionId") REFERENCES "Campus"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_departmentId_institutionId_fkey" FOREIGN KEY ("departmentId", "institutionId") REFERENCES "Department"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Regulation" ADD CONSTRAINT "Regulation_programmeId_institutionId_fkey" FOREIGN KEY ("programmeId", "institutionId") REFERENCES "Programme"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Regulation" ADD CONSTRAINT "Regulation_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseDefinition" ADD CONSTRAINT "CourseDefinition_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseDefinition" ADD CONSTRAINT "CourseDefinition_departmentId_institutionId_fkey" FOREIGN KEY ("departmentId", "institutionId") REFERENCES "Department"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePrerequisite" ADD CONSTRAINT "CoursePrerequisite_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "CourseDefinition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CoursePrerequisite" ADD CONSTRAINT "CoursePrerequisite_requiredCourseId_fkey" FOREIGN KEY ("requiredCourseId") REFERENCES "CourseDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurriculumCourse" ADD CONSTRAINT "CurriculumCourse_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurriculumCourse" ADD CONSTRAINT "CurriculumCourse_regulationId_institutionId_fkey" FOREIGN KEY ("regulationId", "institutionId") REFERENCES "Regulation"("id", "institutionId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CurriculumCourse" ADD CONSTRAINT "CurriculumCourse_courseId_institutionId_fkey" FOREIGN KEY ("courseId", "institutionId") REFERENCES "CourseDefinition"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Section" ADD CONSTRAINT "Section_cohortId_fkey" FOREIGN KEY ("cohortId") REFERENCES "Cohort"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Department" ADD CONSTRAINT "Department_schoolId_institutionId_fkey" FOREIGN KEY ("schoolId", "institutionId") REFERENCES "School"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Cohort" ADD CONSTRAINT "Cohort_regulationId_institutionId_fkey" FOREIGN KEY ("regulationId", "institutionId") REFERENCES "Regulation"("id", "institutionId") ON DELETE RESTRICT ON UPDATE CASCADE;

