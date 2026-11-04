import { prisma } from "@/lib/db/prisma";
import { parseCompetitionSettings } from "@/config/competition-settings";

const ACTIVE_MATCH_STATUSES = ["SPRINT", "PITCH", "SCORING", "VERDICT", "DRAFT"] as const;

/** Server source of truth for monitor/session shortcuts (no client stale state). */
export async function resolveCurrentGroupRankingMatchId(competitionId: string): Promise<{
  matchId: string | null;
  matchCode: string | null;
}> {
  const competition = await prisma.competition.findUnique({
    where: { id: competitionId },
    select: { settings: true },
  });
  if (!competition) return { matchId: null, matchCode: null };

  const settings = parseCompetitionSettings(competition.settings);
  if (settings.currentMatchId) {
    const pinned = await prisma.match.findFirst({
      where: {
        id: settings.currentMatchId,
        competitionId,
        format: "GROUP_RANKING",
      },
      select: { id: true, code: true },
    });
    if (pinned) return { matchId: pinned.id, matchCode: pinned.code };
  }

  const inProgress = await prisma.match.findFirst({
    where: {
      competitionId,
      format: "GROUP_RANKING",
      status: { in: [...ACTIVE_MATCH_STATUSES] },
      resultStatus: { not: "FINALIZED" },
    },
    orderBy: { code: "asc" },
    select: { id: true, code: true },
  });
  if (inProgress) return { matchId: inProgress.id, matchCode: inProgress.code };

  const anySession = await prisma.match.findFirst({
    where: { competitionId, format: "GROUP_RANKING" },
    orderBy: { code: "asc" },
    select: { id: true, code: true },
  });
  return anySession ? { matchId: anySession.id, matchCode: anySession.code } : { matchId: null, matchCode: null };
}
