import type { Role } from "@/server/domain/permissions";

/** Admin-only GROUP_RANKING business controls (finalize, publish, assign judges, open round). */
export function canManageGroupRankingBracket(roles: readonly Role[]): boolean {
  return roles.includes("SUPER_ADMIN") || roles.includes("ADMIN");
}
