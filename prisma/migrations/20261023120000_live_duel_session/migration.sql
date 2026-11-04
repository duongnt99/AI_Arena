-- Live Duel (CK-V3 / Top 2): additive table only. No existing table or column is altered.
-- Absent row means the feature is disabled for that match (default OFF).

-- CreateTable
CREATE TABLE "LiveDuelSession" (
    "id" TEXT NOT NULL,
    "matchId" TEXT NOT NULL,
    "competitionId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "enabledAt" TIMESTAMP(3),
    "enabledById" TEXT,
    "previewScene" JSONB,
    "programScene" JSONB,
    "programVersion" INTEGER NOT NULL DEFAULT 0,
    "programUpdatedAt" TIMESTAMP(3),
    "programUpdatedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LiveDuelSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LiveDuelSession_matchId_key" ON "LiveDuelSession"("matchId");

-- CreateIndex
CREATE INDEX "LiveDuelSession_competitionId_idx" ON "LiveDuelSession"("competitionId");

-- AddForeignKey
ALTER TABLE "LiveDuelSession" ADD CONSTRAINT "LiveDuelSession_matchId_fkey" FOREIGN KEY ("matchId") REFERENCES "Match"("id") ON DELETE CASCADE ON UPDATE CASCADE;
