-- CreateEnum
CREATE TYPE "ContentStatus" AS ENUM ('draft', 'published', 'retired');

-- CreateEnum
CREATE TYPE "AudienceKind" AS ENUM ('public', 'role', 'department', 'programme', 'cohort');

-- CreateEnum
CREATE TYPE "CalendarCategory" AS ENUM ('teaching', 'examination', 'registration', 'holiday', 'deadline', 'event', 'administrative');

-- CreateTable
CREATE TABLE "Office" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "hours" TEXT NOT NULL,

    CONSTRAINT "Office_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CalendarEvent" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "termId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" "CalendarCategory" NOT NULL,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "description" TEXT,
    "audienceKind" "AudienceKind" NOT NULL,
    "audienceRef" TEXT,
    "status" "ContentStatus" NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "contentHash" TEXT NOT NULL,

    CONSTRAINT "CalendarEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notice" (
    "id" TEXT NOT NULL,
    "institutionId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "body" TEXT[],
    "category" TEXT NOT NULL,
    "officeId" TEXT NOT NULL,
    "audienceKind" "AudienceKind" NOT NULL,
    "audienceRef" TEXT,
    "status" "ContentStatus" NOT NULL,
    "publishAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3),
    "relatedEventId" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "contentHash" TEXT NOT NULL,

    CONSTRAINT "Notice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Office_institutionId_code_key" ON "Office"("institutionId", "code");

-- CreateIndex
CREATE INDEX "CalendarEvent_institutionId_status_audienceKind_startsOn_idx" ON "CalendarEvent"("institutionId", "status", "audienceKind", "startsOn");

-- CreateIndex
CREATE INDEX "Notice_institutionId_status_audienceKind_publishAt_idx" ON "Notice"("institutionId", "status", "audienceKind", "publishAt");

-- CreateIndex
CREATE UNIQUE INDEX "Notice_institutionId_slug_key" ON "Notice"("institutionId", "slug");

-- CreateIndex
CREATE UNIQUE INDEX "Notice_institutionId_reference_key" ON "Notice"("institutionId", "reference");

-- AddForeignKey
ALTER TABLE "Office" ADD CONSTRAINT "Office_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CalendarEvent" ADD CONSTRAINT "CalendarEvent_termId_fkey" FOREIGN KEY ("termId") REFERENCES "AcademicTerm"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_officeId_fkey" FOREIGN KEY ("officeId") REFERENCES "Office"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notice" ADD CONSTRAINT "Notice_relatedEventId_fkey" FOREIGN KEY ("relatedEventId") REFERENCES "CalendarEvent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
