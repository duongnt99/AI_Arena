-- CreateEnum
CREATE TYPE "AuditionAdminNormalizedBatchStatus" AS ENUM ('ACTIVE', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "AuditionRankingScoreSource" AS ENUM ('REVIEWER_AVERAGE', 'ADMIN_NORMALIZED');

-- CreateTable
CREATE TABLE "AuditionAdminNormalizedScoreBatch" (
    "id" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "status" "AuditionAdminNormalizedBatchStatus" NOT NULL DEFAULT 'ACTIVE',
    "reason" TEXT NOT NULL,
    "appliedById" TEXT NOT NULL,
    "appliedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "supersededAt" TIMESTAMP(3),
    "sourceFingerprint" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL,

    CONSTRAINT "AuditionAdminNormalizedScoreBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditionAdminNormalizedScore" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "submissionId" TEXT NOT NULL,
    "audCode" TEXT NOT NULL,
    "normalizedScore" DECIMAL(10,4) NOT NULL,

    CONSTRAINT "AuditionAdminNormalizedScore_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditionAdminNormalizedImport" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "fileName" TEXT,
    "fileSha256" TEXT,
    "previewSummary" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditionAdminNormalizedImport_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditionAdminNormalizedScoreBatch_competitionId_status_idx" ON "AuditionAdminNormalizedScoreBatch"("competitionId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AuditionAdminNormalizedScore_batchId_submissionId_key" ON "AuditionAdminNormalizedScore"("batchId", "submissionId");

-- CreateIndex
CREATE INDEX "AuditionAdminNormalizedScore_submissionId_idx" ON "AuditionAdminNormalizedScore"("submissionId");

-- CreateIndex
CREATE UNIQUE INDEX "AuditionAdminNormalizedImport_batchId_key" ON "AuditionAdminNormalizedImport"("batchId");

-- AddForeignKey
ALTER TABLE "AuditionAdminNormalizedScoreBatch" ADD CONSTRAINT "AuditionAdminNormalizedScoreBatch_competitionId_fkey" FOREIGN KEY ("competitionId") REFERENCES "Competition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditionAdminNormalizedScoreBatch" ADD CONSTRAINT "AuditionAdminNormalizedScoreBatch_appliedById_fkey" FOREIGN KEY ("appliedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditionAdminNormalizedScore" ADD CONSTRAINT "AuditionAdminNormalizedScore_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "AuditionAdminNormalizedScoreBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditionAdminNormalizedScore" ADD CONSTRAINT "AuditionAdminNormalizedScore_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "Submission"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditionAdminNormalizedImport" ADD CONSTRAINT "AuditionAdminNormalizedImport_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "AuditionAdminNormalizedScoreBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
