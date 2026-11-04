-- CreateTable
CREATE TABLE "Institution" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Institution_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "ParticipantProfile" ADD COLUMN "institutionId" TEXT,
ADD COLUMN "customInstitutionName" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Institution_code_key" ON "Institution"("code");

-- CreateIndex
CREATE INDEX "Institution_normalizedName_idx" ON "Institution"("normalizedName");

-- CreateIndex
CREATE INDEX "Institution_active_idx" ON "Institution"("active");

-- CreateIndex
CREATE INDEX "ParticipantProfile_institutionId_idx" ON "ParticipantProfile"("institutionId");

-- AddForeignKey
ALTER TABLE "ParticipantProfile" ADD CONSTRAINT "ParticipantProfile_institutionId_fkey" FOREIGN KEY ("institutionId") REFERENCES "Institution"("id") ON DELETE SET NULL ON UPDATE CASCADE;
