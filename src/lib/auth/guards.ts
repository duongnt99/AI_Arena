import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  CHANGE_PASSWORD_PATH,
  mustBlockForPasswordChange,
} from "@/lib/auth/must-change-password";
import {
  hasPermission,
  hasWorkspaceAccess,
  NO_ACCESS_PATH,
  type Permission,
  type Role,
} from "@/server/domain/permissions";

export async function getSessionUser() {
  const session = await auth();
  return session?.user ?? null;
}

export async function requireUser(options?: { allowPendingPasswordChange?: boolean }) {
  const user = await getSessionUser();
  if (!user?.id) redirect("/dang-nhap");
  if (!options?.allowPendingPasswordChange && mustBlockForPasswordChange(user)) {
    redirect(CHANGE_PASSWORD_PATH);
  }
  return user;
}

function redirectForMissingAccess(roles: Role[]) {
  if (!hasWorkspaceAccess(roles as Role[])) {
    redirect(NO_ACCESS_PATH);
  }
  redirect("/403");
}

export async function requirePermission(permission: Permission) {
  const user = await requireUser();
  if (!hasPermission(user.roles as Role[], permission)) {
    redirectForMissingAccess(user.roles as Role[]);
  }
  return user;
}

export async function requireAnyRole(roles: Role[]) {
  const user = await requireUser();
  if (!hasWorkspaceAccess(user.roles as Role[])) {
    redirect(NO_ACCESS_PATH);
  }
  if (user.roles.includes("SUPER_ADMIN")) return user;
  if (!user.roles.some((role) => roles.includes(role))) {
    redirect("/403");
  }
  return user;
}
