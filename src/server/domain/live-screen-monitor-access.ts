import { prisma } from "@/lib/db/prisma";
import type { Role } from "@/server/domain/permissions";

export function isLiveScreenStaffRole(roles: Role[]): boolean {
  return roles.some((role) => ["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"].includes(role));
}

export type LiveScreenMonitorAccessResult =
  | { allowed: true }
  | { allowed: false; reason: "not_assigned" }
  | { allowed: false; reason: "forbidden" };

export async function checkLiveScreenMonitorAccess(params: {
  userId: string;
  roles: Role[];
  contestSessionId: string;
}): Promise<LiveScreenMonitorAccessResult> {
  if (isLiveScreenStaffRole(params.roles)) return { allowed: true };

  if (params.roles.includes("JUDGE")) {
    const assignment = await prisma.judgeAssignment.findFirst({
      where: { matchId: params.contestSessionId, judgeId: params.userId },
      select: { id: true },
    });
    if (assignment) return { allowed: true };
    return { allowed: false, reason: "not_assigned" };
  }

  return { allowed: false, reason: "forbidden" };
}

export async function assertLiveScreenMonitorAccess(params: {
  userId: string;
  roles: Role[];
  contestSessionId: string;
}): Promise<void> {
  const result = await checkLiveScreenMonitorAccess(params);
  if (result.allowed) return;
  throw new Error("Bạn không có quyền xem màn hình của đội thi.");
}
