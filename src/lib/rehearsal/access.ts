import type { Role } from "@/server/domain/permissions";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { prisma } from "@/lib/db/prisma";

const STAFF_ROLES = new Set<Role>(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);

export async function requireRehearsalStaffAccess(runId: string, roles: Role[]) {
  const run = await getActiveRehearsalRun(runId);
  if (!run) return null;
  if (roles.includes("SUPER_ADMIN") || roles.some((r) => STAFF_ROLES.has(r))) {
    return run;
  }
  return null;
}

export async function userBelongsToRehearsalRun(userId: string, competitionId: string) {
  const registration = await prisma.registration.findFirst({
    where: {
      competitionId,
      deletedAt: null,
      OR: [
        { ownerUserId: userId },
        { seats: { some: { userId } } },
        { team: { members: { some: { userId, status: "ACCEPTED" } } } },
      ],
    },
  });
  if (registration) return true;
  const judge = await prisma.judgeAssignment.findFirst({
    where: { judgeId: userId, match: { competitionId } },
  });
  return Boolean(judge);
}
