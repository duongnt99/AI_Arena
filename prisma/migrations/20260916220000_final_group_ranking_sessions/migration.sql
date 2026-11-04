-- CreateEnum
CREATE TYPE "MatchFormat" AS ENUM ('HEAD_TO_HEAD', 'GROUP_RANKING');

-- CreateEnum
CREATE TYPE "MatchSessionResultStatus" AS ENUM ('OPEN', 'READY', 'NEEDS_VERDICT', 'FINALIZED', 'PUBLISHED');

-- CreateEnum
CREATE TYPE "MatchParticipantStatus" AS ENUM ('ACTIVE', 'QUALIFIED', 'ELIMINATED', 'WITHDRAWN');

-- CreateEnum
CREATE TYPE "MatchResultDecisionType" AS ENUM ('AUTO', 'TIEBREAK', 'MANUAL');

-- AlterTable
ALTER TABLE "Match" ADD COLUMN     "format" "MatchFormat" NOT NULL DEFAULT 'HEAD_TO_HEAD',
ADD COLUMN     "qualificationCount" INTEGER,
ADD COLUMN     "resultStatus" "MatchSessionResultStatus" NOT NULL DEFAULT 'OPEN',
ADD COLUMN     "nextSessionMatchId" TEXT,
ADD COLUMN     "finalizedAt" TIMESTAMP(3),
ADD COLUMN     "finalizedById" TEXT,
ADD COLUMN     "resultPublishedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "MatchParticipant" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "finalistId" TEXT NOT NULL,
    "displayOrder" INTEGER NOT NULL,
    "status" "MatchParticipantStatus" NOT NULL DEFAULT 'ACTIVE',
    "rank" INTEGER,
    "aggregateScore" DECIMAL(14,8),
    "tieBreakScore" DECIMAL(14,8),
    "qualifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MatchParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchResultSnapshot" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "rubricId" TEXT NOT NULL,
    "rubricVersionNumber" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "decisionType" "MatchResultDecisionType" NOT NULL,
    "finalizedAt" TIMESTAMP(3) NOT NULL,
    "finalizedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchResultSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MatchSessionVerdict" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "qualifiedFinalistIds" JSONB NOT NULL,
    "reason" TEXT NOT NULL,
    "decidedById" TEXT NOT NULL,
    "decidedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MatchSessionVerdict_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Match_competitionId_format_resultStatus_idx" ON "Match"("competitionId", "format", "resultStatus");

-- CreateIndex
CREATE INDEX "Match_nextSessionMatchId_idx" ON "Match"("nextSessionMatchId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchParticipant_matchId_finalistId_key" ON "MatchParticipant"("matchId", "finalistId");

-- CreateIndex
CREATE INDEX "MatchParticipant_matchId_status_idx" ON "MatchParticipant"("matchId", "status");

-- CreateIndex
CREATE INDEX "MatchParticipant_finalistId_idx" ON "MatchParticipant"("finalistId");

-- CreateIndex
CREATE UNIQUE INDEX "MatchResultSnapshot_matchId_version_key" ON "MatchResultSnapshot"("matchId", "version");

-- CreateIndex
CREATE INDEX "MatchResultSnapshot_matchId_finalizedAt_idx" ON "MatchResultSnapshot"("matchId", "finalizedAt");

-- CreateIndex
CREATE UNIQUE INDEX "MatchSessionVerdict_matchId_key" ON "MatchSessionVerdict"("matchId");

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_nextSessionMatchId_fkey" FOREIGN KEY ("nextSessionMatchId") REFERENCES "Match"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Match" ADD CONSTRAINT "Match_finalizedById_fkey" FOREIGN KEY ("finalizedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchParticipant" ADD CONSTRAINT "MatchParticipant_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchParticipant" ADD CONSTRAINT "MatchParticipant_finalistId_fkey" FOREIGN KEY ("finalistId") REFERENCES "Finalist"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchResultSnapshot" ADD CONSTRAINT "MatchResultSnapshot_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchResultSnapshot" ADD CONSTRAINT "MatchResultSnapshot_finalizedById_fkey" FOREIGN KEY ("finalizedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchSessionVerdict" ADD CONSTRAINT "MatchSessionVerdict_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MatchSessionVerdict" ADD CONSTRAINT "MatchSessionVerdict_decidedById_fkey" FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
