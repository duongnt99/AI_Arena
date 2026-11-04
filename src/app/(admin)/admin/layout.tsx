import { requireAnyRole } from "@/lib/auth/guards";
import { AdminShell } from "@/components/admin/admin-shell";
import { logoutAction } from "@/server/actions/auth-actions";
import type { Metadata } from "next";

export const metadata: Metadata = { robots: { index: false, follow: false }, title: "Quản trị" };

export const dynamic = "force-dynamic";

const NAV_SECTIONS = [
  { title: "Chung", links: [["/admin", "Tổng quan"], ["/admin/content", "Nội dung"], ["/admin/announcements", "Thông báo"], ["/admin/email", "Thông báo email"], ["/admin/faqs", "Câu hỏi thường gặp"]] },
  { title: "Vòng tuyển chọn", links: [["/admin/registrations", "Hồ sơ đăng ký"], ["/admin/submissions", "Bài dự thi"], ["/admin/reviewers", "Người chấm vòng loại"], ["/admin/review-assignments", "Phân công chấm"], ["/admin/audition-reviewer-monitoring", "Theo dõi chấm Reviewer"], ["/admin/rubrics", "Bộ tiêu chí chấm"], ["/admin/finalists", "Đội vào chung kết"]] },
  { title: "Vòng chung kết", links: [["/admin/bracket", "Bảng đấu"], ["/admin/challenges", "Đề thi"], ["/admin/judges", "Giám khảo"], ["/admin/scoring", "Chấm chung kết"], ["/admin/finals-rehearsal", "Finals rehearsal"]] },
  { title: "Hệ thống", links: [["/admin/users", "Tài khoản"], ["/admin/roles", "Phân quyền"], ["/admin/settings", "Cài đặt cuộc thi"], ["/admin/operations", "Vận hành kỹ thuật"], ["/admin/incidents", "Sự cố"], ["/admin/audit", "Nhật ký hệ thống"], ["/admin/exports", "Xuất dữ liệu"]] },
] as const;

export default async function Layout({ children }: { children: React.ReactNode }) {
  await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  return (
    <AdminShell navSections={NAV_SECTIONS} logoutAction={logoutAction}>
      {children}
    </AdminShell>
  );
}
