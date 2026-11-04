-- AlterEnum
ALTER TYPE "FileKind" ADD VALUE IF NOT EXISTS 'FINALIST_PUBLIC_IMAGE';

-- CreateTable
CREATE TABLE "FinalistPublicProfile" (
    "id" TEXT NOT NULL,
    "finalistId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "teamImageAssetId" TEXT,
    "projectTitle" TEXT NOT NULL DEFAULT '',
    "projectDescription" TEXT NOT NULL DEFAULT '',
    "highlightsMarkdown" TEXT NOT NULL DEFAULT '',
    "videoUrl" TEXT,
    "demoUrl" TEXT,
    "membersJson" JSONB NOT NULL DEFAULT '[]',
    "showProjectTitle" BOOLEAN NOT NULL DEFAULT true,
    "showDescription" BOOLEAN NOT NULL DEFAULT true,
    "showHighlights" BOOLEAN NOT NULL DEFAULT true,
    "showVideo" BOOLEAN NOT NULL DEFAULT true,
    "showDemo" BOOLEAN NOT NULL DEFAULT true,
    "showMembers" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FinalistPublicProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "FinalistPublicProfile_finalistId_key" ON "FinalistPublicProfile"("finalistId");
CREATE UNIQUE INDEX "FinalistPublicProfile_slug_key" ON "FinalistPublicProfile"("slug");
CREATE INDEX "FinalistPublicProfile_slug_idx" ON "FinalistPublicProfile"("slug");

ALTER TABLE "FinalistPublicProfile" ADD CONSTRAINT "FinalistPublicProfile_finalistId_fkey" FOREIGN KEY ("finalistId") REFERENCES "Finalist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "FinalistPublicProfile" ADD CONSTRAINT "FinalistPublicProfile_teamImageAssetId_fkey" FOREIGN KEY ("teamImageAssetId") REFERENCES "FileAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;
