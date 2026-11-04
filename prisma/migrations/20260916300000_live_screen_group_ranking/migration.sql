ALTER TABLE "MatchParticipant"
ADD COLUMN "screenShareEmergencyHidden" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "Match"
ADD COLUMN "presentationParticipantId" TEXT;

ALTER TABLE "Match"
ADD CONSTRAINT "Match_presentationParticipantId_fkey"
FOREIGN KEY ("presentationParticipantId") REFERENCES "MatchParticipant"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "Match_presentationParticipantId_idx" ON "Match"("presentationParticipantId");
