import { prisma } from "@/lib/db/prisma";
import { getProductionCompetition } from "@/server/services/competition-service";
import { parseCompetitionSettings } from "@/config/competition-settings";
import type { MatchFormat, ReviewStatus } from "@prisma/client";

export type JudgePortalAssignment = {
  id: string;
  matchId: string;
  status: ReviewStatus;
  matchCode: string;
  matchFormat: MatchFormat;
  roundName: string;
  headline: string;
  submittedAt: Date | null;
  isCurrentFocus: boolean;
};

function matchHeadline(match: {
  format: MatchFormat;
  code: string;
  competitorA: { displayName: string } | null;
  competitorB: { displayName: string } | null;
  round: { displayName: string };
}): string {
  if (match.format === "GROUP_RANKING") {
    return `${match.code} · ${match.round.displayName}`;
  }
  const a = match.competitorA?.displayName ?? "—";
  const b = match.competitorB?.displayName ?? "—";
  return `${match.code}: ${a} vs ${b}`;
}

export async function listJudgePortalAssignments(judgeId: string): Promise<{
  active: JudgePortalAssignment[];
  history: JudgePortalAssignment[];
}> {
  const production = await getProductionCompetition();
  const currentMatchId = production
    ? parseCompetitionSettings(production.settings).currentMatchId
    : null;

  const assignments = await prisma.judgeAssignment.findMany({
    where: { judgeId },
    include: {
      match: {
        include: {
          round: true,
          competitorA: true,
          competitorB: true,
        },
      },
      scores: {
        select: { submittedAt: true, status: true },
        orderBy: { submittedAt: "desc" },
        take: 1,
      },
    },
    orderBy: [{ match: { code: "asc" } }],
  });

  const mapped: JudgePortalAssignment[] = assignments.map((row) => ({
    id: row.id,
    matchId: row.matchId,
    status: row.status,
    matchCode: row.match.code,
    matchFormat: row.match.format,
    roundName: row.match.round.displayName,
    headline: matchHeadline(row.match),
    submittedAt: row.scores[0]?.submittedAt ?? null,
    isCurrentFocus: Boolean(currentMatchId && row.matchId === currentMatchId),
  }));

  const history = mapped.filter((row) => row.status === "SUBMITTED" || row.status === "LOCKED");
  const active = mapped
    .filter((row) => row.status !== "SUBMITTED" && row.status !== "LOCKED")
    .sort((a, b) => {
      if (a.isCurrentFocus !== b.isCurrentFocus) return a.isCurrentFocus ? -1 : 1;
      return a.matchCode.localeCompare(b.matchCode);
    });

  return { active, history: history.sort((a, b) => b.matchCode.localeCompare(a.matchCode)) };
}

export async function getRubricForJudgeAssignment(assignment: {
  competitionId: string;
  scores: Array<{ rubricId: string }>;
}) {
  const rubricId = assignment.scores[0]?.rubricId;
  if (rubricId) {
    const historical = await prisma.rubric.findUnique({
      where: { id: rubricId },
      include: { criteria: { orderBy: { displayOrder: "asc" } } },
    });
    if (historical) return historical;
  }
  const { getFinalsRubricForCompetition } = await import("@/server/services/finals-rubric-service");
  return getFinalsRubricForCompetition(assignment.competitionId);
}
