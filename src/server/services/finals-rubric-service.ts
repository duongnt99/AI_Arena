import { prisma } from "@/lib/db/prisma";
import { parseCompetitionSettings } from "@/config/competition-settings";
import { getActiveRubric } from "@/server/services/review-service";

export async function getFinalsRubricForCompetition(competitionId: string) {
  const competition = await prisma.competition.findUniqueOrThrow({
    where: { id: competitionId },
  });
  const settings = parseCompetitionSettings(competition.settings);
  if (settings.finalsLockedRubricId) {
    const locked = await prisma.rubric.findFirst({
      where: {
        id: settings.finalsLockedRubricId,
        competitionId,
        stage: "FINAL",
      },
      include: { criteria: { orderBy: { displayOrder: "asc" } } },
    });
    if (locked) {
      return locked;
    }
  }
  return getActiveRubric(competitionId, "FINAL");
}

export async function lockFinalsRubricForCompetition(params: {
  competitionId: string;
  rubricId: string;
  rubricVersionNumber: number;
}) {
  const competition = await prisma.competition.findUniqueOrThrow({
    where: { id: params.competitionId },
  });
  const settings = parseCompetitionSettings(competition.settings);
  if (
    settings.finalsLockedRubricId &&
    settings.finalsLockedRubricId !== params.rubricId
  ) {
    throw new Error("Rubric chung kết đã được khóa cho toàn bộ vòng CK.");
  }
  await prisma.competition.update({
    where: { id: params.competitionId, version: competition.version },
    data: {
      settings: {
        ...settings,
        finalsLockedRubricId: params.rubricId,
        finalsLockedRubricVersionNumber: params.rubricVersionNumber,
      },
      version: { increment: 1 },
    },
  });
}
