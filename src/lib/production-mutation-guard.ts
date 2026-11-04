import { prisma } from "@/lib/db/prisma";
import { getProductionCompetition } from "@/server/services/competition-service";

export async function assertSafeRehearsalScriptEnvironment(scriptName: string) {
  if (process.env.NODE_ENV === "production") {
    throw new Error(`${scriptName} không được chạy khi NODE_ENV=production.`);
  }
  const production = await getProductionCompetition();
  if (!production) return;
  const url = process.env.DATABASE_URL ?? "";
  if (url.includes("production") || url.includes("promptoff_prod")) {
    throw new Error(`${scriptName} bị chặn: DATABASE_URL có vẻ là production.`);
  }
  if (process.env.REHEARSAL_FINALS_RESET === "1") {
    const rehearsalCount = await prisma.competition.count({ where: { isRehearsal: true } });
    if (rehearsalCount === 0) {
      throw new Error(
        `${scriptName}: REHEARSAL_FINALS_RESET=1 nhưng không có competition rehearsal — không reset production.`,
      );
    }
  }
}

/** Blocks destructive rehearsal scripts from mutating production finals data. */
export async function assertRehearsalScriptMayMutateCompetition(
  competitionId: string,
  scriptName: string,
) {
  const competition = await prisma.competition.findUnique({
    where: { id: competitionId },
    select: { isRehearsal: true, slug: true },
  });
  if (!competition) {
    throw new Error(`${scriptName}: competition không tồn tại (${competitionId}).`);
  }
  if (!competition.isRehearsal) {
    throw new Error(
      `${scriptName}: không được mutate finals production (slug=${competition.slug}). Dùng Admin → Finals rehearsal.`,
    );
  }
}

export async function assertCompetitionIsRehearsalTarget(competitionId: string, scriptName: string) {
  const competition = await prisma.competition.findUnique({
    where: { id: competitionId },
    select: { isRehearsal: true, slug: true },
  });
  if (!competition?.isRehearsal) {
    throw new Error(`${scriptName} chỉ được thao tác trên competition rehearsal (id=${competitionId}).`);
  }
}
