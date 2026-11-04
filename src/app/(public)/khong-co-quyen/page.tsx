import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccessFallback } from "@/components/auth/access-fallback";
import { auth } from "@/lib/auth";
import { hasWorkspaceAccess, homePathForRoles } from "@/server/domain/permissions";

export const metadata: Metadata = { title: "Chưa có quyền truy cập", robots: { index: false, follow: false } };

export default async function NoAccessPage() {
  const session = await auth();
  if (!session?.user) {
    redirect("/dang-nhap");
  }
  if (hasWorkspaceAccess(session.user.roles)) {
    redirect(homePathForRoles(session.user.roles));
  }
  return (
    <AccessFallback
      title="Chưa có quyền truy cập"
      description="Tài khoản của bạn hiện chưa được cấp quyền truy cập hệ thống. Vui lòng liên hệ ban tổ chức nếu bạn cần hỗ trợ."
    />
  );
}
