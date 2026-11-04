import { auth } from "@/lib/auth";
import { hasPermission, type Role } from "@/server/domain/permissions";

const ADMIN_DASHBOARD_ROLES = new Set<Role>(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);

export type SchoolStatisticsApiAuthResult =
  | { ok: true }
  | { ok: false; status: 401 | 403; message: string };

export async function authorizeSchoolStatisticsApi(): Promise<SchoolStatisticsApiAuthResult> {
  const session = await auth();
  if (!session?.user?.id) {
    return { ok: false, status: 401, message: "Chưa đăng nhập." };
  }

  const roles = session.user.roles as Role[];
  const allowed =
    roles.some((role) => ADMIN_DASHBOARD_ROLES.has(role)) ||
    hasPermission(roles, "registration:manage");
  if (!allowed) {
    return { ok: false, status: 403, message: "Không có quyền truy cập thống kê." };
  }

  return { ok: true };
}

export const schoolStatisticsCacheHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
} as const;
