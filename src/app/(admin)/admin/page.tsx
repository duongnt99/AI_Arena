import { prisma } from "@/lib/db/prisma";
import { getProductionCompetition } from "@/server/services/competition-service";
import { getSchoolStatistics } from "@/server/services/school-statistics-service";
import { getProductionSubmissionStatusCounts } from "@/server/services/admin-submission-query";
import { summarizeInstitutionNormalization } from "@/server/services/institution-normalization-service";
import { Card } from "@/components/ui/form";
import { SchoolStatisticsSection } from "@/components/admin/school-statistics-section";
import { InstitutionNormalizationPanel } from "@/components/admin/institution-normalization-panel";
import { getSessionUser } from "@/lib/auth/guards";
import { hasPermission } from "@/server/domain/permissions";
import type { Role } from "@/server/domain/permissions";

export default async function Page() {
  const competition = await getProductionCompetition();
  const sessionUser = await getSessionUser();
  const canNormalize = Boolean(
    sessionUser && hasPermission(sessionUser.roles as Role[], "export:pii"),
  );
  const [users, activeUsers, registrations, submissionCounts, schoolStats, normalization] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { status: "ACTIVE", deletedAt: null } }),
    prisma.registration.groupBy({ by: ["status"], _count: true }),
    getProductionSubmissionStatusCounts(),
    getSchoolStatistics(),
    canNormalize && competition ? summarizeInstitutionNormalization(competition.id) : Promise.resolve(null),
  ]);
  const submissionStatusRows = Object.entries(submissionCounts.byStatus).map(([status, count]) => ({
    status,
    _count: count,
  }));
  return (
    <div>
      <h1 className="display text-3xl">Bảng điều khiển</h1>
      <p className="mt-1 text-sm text-slate-600">{competition?.name} {competition?.isRehearsal ? "(Rehearsal)" : ""}</p>
      <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>Tài khoản: {users}</Card>
        <Card>Tài khoản hoạt động: {activeUsers}</Card>
        <Card>Hồ sơ: {registrations.reduce((s, i) => s + i._count, 0)}</Card>
        <Card>Bài nộp: {submissionCounts.total}</Card>
      </div>
      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="font-semibold">Đăng ký theo trạng thái</h2>
          <ul className="mt-2 text-sm">
            {registrations.map((row) => (
              <li key={row.status}>
                {row.status}: {row._count}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <h2 className="font-semibold">Submission theo trạng thái</h2>
          <ul className="mt-2 text-sm">
            {submissionStatusRows.map((row) => (
              <li key={row.status}>
                {row.status}: {row._count}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <SchoolStatisticsSection initialStats={schoolStats} />
      {normalization ? (
        <div className="mt-6">
          <InstitutionNormalizationPanel
            total={normalization.total}
            genericVnu={normalization.genericVnu}
            otherUnstandardized={normalization.otherUnstandardized}
            queue={normalization.queue}
          />
        </div>
      ) : null}
    </div>
  );
}
