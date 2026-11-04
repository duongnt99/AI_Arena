import { prisma } from "@/lib/db/prisma";
import { parseCompetitionSettings } from "@/config/competition-settings";
import type { LeaderboardRow } from "@/components/admin/group-ranking-leaderboard";
import type { AggregateCutoffTieState } from "@/server/domain/final-session-ranking";
import { previewSessionRanking } from "@/server/services/final-session-service";
import { listChallengeBankForCompetition } from "@/server/services/match-challenge-service";

export async function buildSessionLeaderboard(matchId: string): Promise<{
  rows: LeaderboardRow[];
  qualificationCount: number;
  judgingComplete: boolean;
  needsVerdict: boolean;
  cutoffTie: AggregateCutoffTieState | null;
  tieBreakCode: string;
  matchCode: string;
  resultStatus: string;
  matchVersion: number;
}> {
  const preview = await previewSessionRanking(matchId);
  const { match, ranking, judgingComplete, settings } = preview;
  const finalistNames = await prisma.finalist.findMany({
    where: { id: { in: match.participants.map((p) => p.finalistId) } },
    select: { id: true, displayName: true },
  });
  const nameById = new Map(finalistNames.map((f) => [f.id, f.displayName]));

  const rows: LeaderboardRow[] = ranking.rankings.map((row) => {
    const submittedJudges = new Set(
      match.judgeAssignments
        .filter((assignment) => assignment.status === "SUBMITTED")
        .filter((assignment) =>
          assignment.scores.some(
            (score) => score.competitorId === row.finalistId && score.status === "SUBMITTED",
          ),
        )
        .map((assignment) => assignment.judgeId),
    );
    return {
      ...row,
      teamName: nameById.get(row.finalistId) ?? row.finalistId,
      judgesSubmitted: submittedJudges.size,
      judgesRequired: Math.max(settings.numberOfJudgesPerMatch, match.judgeAssignments.length),
    };
  });

  const previewNeedsVerdict =
    judgingComplete && ranking.needsVerdict && match.resultStatus !== "NEEDS_VERDICT";

  return {
    rows,
    qualificationCount: match.qualificationCount ?? 0,
    judgingComplete,
    needsVerdict: previewNeedsVerdict || match.resultStatus === "NEEDS_VERDICT",
    cutoffTie:
      judgingComplete || match.resultStatus === "NEEDS_VERDICT" ? ranking.cutoffTie : null,
    tieBreakCode: preview.tieBreakCode,
    matchCode: match.code,
    resultStatus: match.resultStatus,
    matchVersion: match.version,
  };
}

export async function getFinalsControlRoomData(competitionId: string) {
  const competition = await prisma.competition.findUniqueOrThrow({
    where: { id: competitionId },
  });
  const settings = parseCompetitionSettings(competition.settings);
  const [sessions, challenges] = await Promise.all([
    prisma.match.findMany({
      where: { competitionId, format: "GROUP_RANKING" },
      include: {
        round: true,
        challenge: { select: { id: true, title: true } },
        participants: { include: { finalist: true }, orderBy: { displayOrder: "asc" } },
        judgeAssignments: { include: { judge: true } },
        timers: { orderBy: { kind: "asc" } },
      },
      orderBy: { code: "asc" },
    }),
    listChallengeBankForCompetition(competitionId),
  ]);

  const sessionSummaries = await Promise.all(
    sessions.map(async (session) => {
      let leaderboard = null;
      try {
        leaderboard = await buildSessionLeaderboard(session.id);
      } catch {
        leaderboard = null;
      }
      const activeCount = session.participants.filter((p) => p.status === "ACTIVE").length;
      const judgesSubmitted = session.judgeAssignments.filter((a) => a.status === "SUBMITTED").length;
      const judgesAssigned = session.judgeAssignments.length;
      const judgesConfiguredMin = settings.numberOfJudgesPerMatch;
      const judgesRequired = Math.max(judgesConfiguredMin, judgesAssigned);
      return {
        session,
        activeCount,
        judgesSubmitted,
        judgesAssigned,
        judgesConfiguredMin,
        judgesRequired,
        leaderboard,
      };
    }),
  );

  return {
    settings,
    sessions: sessionSummaries,
    hasGroupRanking: sessions.length > 0,
    challenges,
  };
}
