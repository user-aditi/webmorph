-- AlterTable
ALTER TABLE "StudentAssignment" ADD COLUMN "questions" TEXT[] DEFAULT ARRAY[]::TEXT[];
