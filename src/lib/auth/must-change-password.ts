import type { Role } from "@/server/domain/permissions";

export const CHANGE_PASSWORD_PATH = "/auth/doi-mat-khau";

export function rolesSubjectToForcedPasswordChange(roles: Role[]): boolean {
  return roles.includes("REVIEWER") || roles.includes("JUDGE");
}

export function mustBlockForPasswordChange(user: {
  mustChangePassword: boolean;
  roles: Role[];
}): boolean {
  return user.mustChangePassword && rolesSubjectToForcedPasswordChange(user.roles);
}

export async function mustChangePasswordForStaffUser(
  userId: string,
  roles: Role[],
): Promise<boolean> {
  if (!rolesSubjectToForcedPasswordChange(roles)) return false;
  const { prisma } = await import("@/lib/db/prisma");
  const row = await prisma.user.findUnique({
    where: { id: userId },
    select: { mustChangePassword: true },
  });
  return Boolean(row?.mustChangePassword);
}
