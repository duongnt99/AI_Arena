-- AlterTable
ALTER TABLE "User" ADD COLUMN "isTestAccount" BOOLEAN NOT NULL DEFAULT false;

-- CreateEnum
CREATE TYPE "FinalsRehearsalRunStatus" AS ENUM ('ACTIVE', 'DELETED');

-- CreateTable
CREATE TABLE "FinalsRehearsalRun" (
    "id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "status" "FinalsRehearsalRunStatus" NOT NULL DEFAULT 'ACTIVE',
    "manifest" JSONB NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "FinalsRehearsalRun_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FinalsRehearsalRun_competitionId_key" ON "FinalsRehearsalRun"("competitionId");
CREATE INDEX "FinalsRehearsalRun_status_idx" ON "FinalsRehearsalRun"("status");
CREATE INDEX "FinalsRehearsalRun_createdAt_idx" ON "FinalsRehearsalRun"("createdAt");

-- AddForeignKey
ALTER TABLE "FinalsRehearsalRun" ADD CONSTRAINT "FinalsRehearsalRun_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FinalsRehearsalRun" ADD CONSTRAINT "FinalsRehearsalRun_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
