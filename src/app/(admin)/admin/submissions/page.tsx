import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  DEFAULT_SUBMISSION_PAGE_SIZE,
  listAdminSubmissions,
} from "@/server/services/admin-submission-query";
import { AdminSubmissionsList } from "@/components/admin/admin-submissions-list";
import {
  clampAdminSubmissionListPage,
  parseAdminSubmissionListPage,
  parseAdminSubmissionListSearch,
  parseAdminSubmissionListStatus,
} from "@/server/domain/admin-submission-list-params";
import { assignAuditionSubmissionCodes } from "@/server/domain/audition-submission-code";
import { countSubmissionVersionAttachments } from "@/server/domain/submission-version-assets";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  await requirePermission("submission:manage");
  const competition = await getProductionCompetition();
  const sp = await searchParams;
  const status = parseAdminSubmissionListStatus(sp.status);
  const search = parseAdminSubmissionListSearch(sp.q);
  const requestedPage = parseAdminSubmissionListPage(sp.page);

  if (!competition) {
    return (
      <div>
        <h1 className="display text-3xl">Bài Audition</h1>
        <p className="mt-4 text-sm text-slate-600">Chưa có cuộc thi production.</p>
      </div>
    );
  }

  const firstPass = await listAdminSubmissions({
    competitionId: competition.id,
    status,
    search,
    page: requestedPage,
    pageSize: DEFAULT_SUBMISSION_PAGE_SIZE,
  });
  const page = clampAdminSubmissionListPage(
    requestedPage,
    firstPass.totalCount,
    firstPass.pageSize,
  );
  const { items, totalCount, pageSize } =
    page === requestedPage
      ? firstPass
      : await listAdminSubmissions({
          competitionId: competition.id,
          status,
          search,
          page,
          pageSize: DEFAULT_SUBMISSION_PAGE_SIZE,
        });

  const codes = assignAuditionSubmissionCodes(items.map((item) => item.id));
  const listItems = items.map((item) => ({
    id: item.id,
    status: item.status,
    currentVersionId: item.currentVersionId,
    updatedAtIso: item.updatedAt.toISOString(),
    submittedAtIso: item.submittedAt?.toISOString() ?? null,
    submissionCode: codes.get(item.id) ?? "",
    attachmentCount: countSubmissionVersionAttachments(item.currentVersion),
    registration: {
      code: item.registration.code,
      status: item.registration.status,
      team: item.registration.team ? { teamName: item.registration.team.teamName } : null,
      owner: {
        name: item.registration.owner.name,
        email: item.registration.owner.email,
      },
    },
    title: item.currentVersion?.submissionTitle?.trim() || "Chưa có tiêu đề",
  }));

  return (
    <div>
      <h1 className="display text-3xl">Bài Audition</h1>
      <p className="mt-1 text-sm text-slate-600">{competition.name}</p>
      <AdminSubmissionsList
        items={listItems}
        totalCount={totalCount}
        page={page}
        pageSize={pageSize}
        status={status}
        search={search}
      />
    </div>
  );
}
