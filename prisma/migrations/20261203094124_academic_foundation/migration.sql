-- CreateEnum
CREATE TYPE "DatasetMode" AS ENUM ('synthetic_demo', 'public_verified');

-- CreateTable
CREATE TABLE "DatasetContext" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "programme" TEXT NOT NULL,
    "batch" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "timeZone" TEXT NOT NULL,
    "mode" "DatasetMode" NOT NULL,

    CONSTRAINT "DatasetContext_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Course" (
    "id" TEXT NOT NULL,
    "contextId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "credits" INTEGER NOT NULL,
    "topics" TEXT[],

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Exam" (
    "id" TEXT NOT NULL,
    "contextId" TEXT NOT NULL,
    "courseCode" TEXT NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "status" TEXT NOT NULL,

    CONSTRAINT "Exam_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Course_contextId_code_key" ON "Course"("contextId", "code");

-- CreateIndex
CREATE INDEX "Exam_contextId_startsAt_idx" ON "Exam"("contextId", "startsAt");

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_contextId_fkey" FOREIGN KEY ("contextId") REFERENCES "DatasetContext"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Exam" ADD CONSTRAINT "Exam_contextId_courseCode_fkey" FOREIGN KEY ("contextId", "courseCode") REFERENCES "Course"("contextId", "code") ON DELETE RESTRICT ON UPDATE CASCADE;
