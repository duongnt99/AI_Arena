import { prisma } from "@/lib/db/prisma";
import type { Role } from "@/server/domain/permissions";

export async function loadSessionRoles(
  userId: string,
): Promise<{ email: string; roles: Role[]; mustChangePassword: boolean; passwordChangedAt: Date | null } | null> {
  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    include: { roleAssignments: { where: { revokedAt: null } } },
  });
  if (!dbUser || dbUser.deletedAt || dbUser.status !== "ACTIVE") {
    return null;
  }
  return {
    email: dbUser.email,
    roles: dbUser.roleAssignments.map((item) => item.role as Role),
    mustChangePassword: dbUser.mustChangePassword,
    passwordChangedAt: dbUser.passwordChangedAt,
  };
}
