import { RegistrationsTable } from "@/components/admin/registrations-table";
import {
  ADMIN_REGISTRATIONS_PAGE_SIZE,
  listAdminRegistrations,
} from "@/server/services/admin-registration-list-service";
import { getAdminRegistrationRosterSummary } from "@/server/services/admin-registration-roster-summary";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string; profile?: string; members?: string; type?: string }>;
}) {
  const { q, page, profile, members, type } = await searchParams;
  const currentPage = Number(page ?? 1);
  const profileFilter =
    profile === "complete" || profile === "incomplete" ? profile : "all";
  const memberCountFilter = members ?? "all";
  const typeFilter = type === "TEAM" || type === "INDIVIDUAL" ? type : "all";
  const [{ items, total }, rosterSummary] = await Promise.all([
    listAdminRegistrations({
      q,
      page: currentPage,
      take: ADMIN_REGISTRATIONS_PAGE_SIZE,
      profileFilter,
      memberCountFilter,
      typeFilter,
    }),
    getAdminRegistrationRosterSummary(),
  ]);

  return (
    <div>
      <h1 className="display text-3xl">Hồ sơ đăng ký</h1>
      <p className="mt-2 text-sm text-slate-600">
        Cuộc thi thi theo đội: mỗi đội từ 02 đến 03 thành viên (chỉ tính thành viên đã chấp nhận lời mời).
      </p>
      <RegistrationsTable
        items={items}
        total={total}
        page={currentPage}
        pageSize={ADMIN_REGISTRATIONS_PAGE_SIZE}
        q={q}
        profileFilter={profileFilter}
        memberCountFilter={memberCountFilter}
        typeFilter={typeFilter}
        rosterSummary={{
          teamsNeedingMembers: rosterSummary.teamsNeedingMembers,
          soloSubmittedishCount: rosterSummary.soloSubmittedishCount,
        }}
      />
    </div>
  );
}
