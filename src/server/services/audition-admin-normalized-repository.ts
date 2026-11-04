import { prisma } from "@/lib/db/prisma";

export async function getActiveAuditionAdminNormalizedBatch(competitionId: string) {
  return prisma.auditionAdminNormalizedScoreBatch.findFirst({
    where: { competitionId, status: "ACTIVE" },
    orderBy: { appliedAt: "desc" },
    include: { scores: true },
  });
}

export async function hasActiveAuditionAdminNormalizedBatch(competitionId: string): Promise<boolean> {
  return Boolean(await getActiveAuditionAdminNormalizedBatch(competitionId));
}

export async function loadActiveNormalizedScoreMap(
  competitionId: string,
): Promise<Map<string, string>> {
  const batch = await getActiveAuditionAdminNormalizedBatch(competitionId);
  if (!batch) return new Map();
  return new Map(batch.scores.map((row) => [row.submissionId, row.normalizedScore.toString()]));
}
