-- CreateEnum
CREATE TYPE "AuditionScoreCalibrationStatus" AS ENUM ('ACTIVE', 'CLOSED');

-- CreateTable
CREATE TABLE "AuditionScoreCalibrationRun" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "status" "AuditionScoreCalibrationStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "startedById" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    "previewSummary" JSONB,

    CONSTRAINT "AuditionScoreCalibrationRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditionScoreCalibrationSnapshot" (
    "id" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "reviewAssignmentId" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "reviewerId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "AuditionScoreCalibrationSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditionScoreCalibrationRun_competitionId_status_idx" ON "AuditionScoreCalibrationRun"("competitionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AuditionScoreCalibrationSnapshot_runId_reviewAssignmentId_key" ON "AuditionScoreCalibrationSnapshot"("runId", "reviewAssignmentId");

-- CreateIndex
CREATE INDEX "AuditionScoreCalibrationSnapshot_submissionId_idx" ON "AuditionScoreCalibrationSnapshot"("submissionId");

-- AddForeignKey
ALTER TABLE "AuditionScoreCalibrationRun" ADD CONSTRAINT "AuditionScoreCalibrationRun_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditionScoreCalibrationRun" ADD CONSTRAINT "AuditionScoreCalibrationRun_startedById_fkey" FOREIGN KEY ("startedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditionScoreCalibrationSnapshot" ADD CONSTRAINT "AuditionScoreCalibrationSnapshot_runId_fkey" FOREIGN KEY ("runId") REFERENCES "AuditionScoreCalibrationRun"("id") ON DELETE CASCADE ON UPDATE CASCADE;
