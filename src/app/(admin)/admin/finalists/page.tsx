import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { Card, Badge } from "@/components/ui/form";
import { loadAuditionRankingAdminRows } from "@/server/services/audition-admin-insights-service";
import { AuditionRankingPanel } from "@/components/admin/audition-ranking-panel";
import type { AuditionRankingQueueFilter } from "@/lib/audition-ranking-filters";
import { getProductionCompetition } from "@/server/services/competition-service";
import { registrationPublicLabel } from "@/server/services/finalist-service";
import { requirePermission } from "@/lib/auth/guards";
import { FinalistStatusForms, LockFinalistsForm, PublishFinalistsForm } from "@/components/admin/finalist-forms";
import { formatAuditionScorePair } from "@/server/domain/scoring";
import { AuditionResultsPublishCheckPanel } from "@/components/admin/audition-results-publish-check-panel";
import { loadAuditionResultsPublishCheck } from "@/server/services/participant-audition-results-service";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ queue?: string }>;
}) {
  await requirePermission("finalist:manage");
  const { queue } = await searchParams;
  const competition = await getProductionCompetition();
  const ranking = competition ? await loadAuditionRankingAdminRows(competition.id) : [];
  const publishCheck = competition ? await loadAuditionResultsPublishCheck(competition.id) : null;
  const initialQueue: AuditionRankingQueueFilter =
    queue === "gap" || queue === "band" || queue === "tie" ? queue : "";
  const rankByRegistration = new Map(ranking.map((row) => [row.registrationId, row]));
  const registrations = competition
    ? await prisma.registration.findMany({
        where: {
          competitionId: competition.id,
          deletedAt: null,
          status: { notIn: ["DRAFT", "WITHDRAWN"] },
        },
        include: { team: true, owner: { include: { profile: true } }, finalist: true },
        orderBy: { code: "asc" },
      })
    : [];
  const submissions = competition
    ? await prisma.submission.findMany({
        where: { competitionId: competition.id, deletedAt: null },
        select: { id: true, registrationId: true, status: true },
      })
    : [];
  const submissionByRegistration = new Map(submissions.map((row) => [row.registrationId, row]));

  const finalists = await prisma.finalist.findMany({
    include: { registration: { include: { team: true, owner: { include: { profile: true } } } } },
    orderBy: [{ seed: "asc" }, { createdAt: "asc" }],
  });

  const candidates = registrations.map((item) => {
    const rank = rankByRegistration.get(item.id);
    const submission = submissionByRegistration.get(item.id);
    const leaderName =
      item.owner?.profile?.fullName || item.owner?.name || registrationPublicLabel(item);
    return {
      id: item.id,
      teamName: registrationPublicLabel(item),
      registrationCode: item.code,
      submissionId: submission?.id ?? null,
      submissionStatus: submission?.status ?? null,
      leaderName,
      leaderEmail: item.owner?.email ?? "",
      status: item.status,
      alreadySelected: item.status === "SELECTED",
      rankHint: rank
        ? `${rank.rank ? `#${rank.rank} · ` : ""}${rank.completedReviews}/2 review${rank.aggregate ? ` · ${formatAuditionScorePair(rank.aggregate)}` : " · chưa đủ 2 phiếu"}`
        : "chưa có bài Audition trong bảng xếp hạng",
    };
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="display text-3xl">Đội vào chung kết</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          BTC chọn hồ sơ vào chung kết (không tự nhảy từ điểm Audition). Khóa lựa chọn → hồ sơ{" "}
          <strong>SELECTED</strong> + bản ghi Finalist. Công bố riêng hoặc hàng loạt thì mới hiện trên{" "}
          <code>/finalists</code>. Có thể bỏ SELECTED hoặc ẩn công khai bất kỳ lúc nào (trừ khi đội đang thi).
        </p>
      </div>

      <Card>
        <h2 className="font-semibold">Bảng xếp hạng Audition</h2>
        <p className="mt-1 text-sm text-slate-600">
          Chỉ bài đã nộp và còn đủ điều kiện. Điểm cuối là trung bình 2 reviewer. Hòa đúng ngưỡng top 8 không tự chọn.
        </p>
        <AuditionRankingPanel rows={ranking} initialQueue={initialQueue} />
      </Card>

      <Card>
        <h2 className="font-semibold">Chọn vào chung kết</h2>
        <div className="mt-3">
          <LockFinalistsForm candidates={candidates} />
        </div>
      </Card>

      {publishCheck ? (
        <AuditionResultsPublishCheckPanel published={publishCheck.published} rows={publishCheck.rows} />
      ) : null}

      <Card>
        <h2 className="font-semibold">Công bố công khai</h2>
        <div className="mt-3">
          <PublishFinalistsForm />
        </div>
      </Card>

      <div className="space-y-2">
        <h2 className="font-semibold">Danh sách đội vào chung kết</h2>
        {finalists.length === 0 ? <p className="text-sm text-slate-600">Chưa có finalist.</p> : null}
        {finalists.map((item) => {
          const selected = item.registration.status === "SELECTED";
          return (
            <Card key={item.id}>
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-semibold">{item.displayName}</p>
                <Badge>{item.registration.code}</Badge>
                <Badge tone={selected ? "green" : "slate"}>{item.registration.status}</Badge>
                <Badge tone={item.published ? "gold" : "slate"}>
                  {item.published ? "Công khai" : "Chưa công bố"}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {item.institutionPublic ?? "—"}
                {item.seed != null ? ` · seed ${item.seed}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <Link
                  href={`/admin/finalists/${item.id}/public-profile`}
                  className="inline-flex items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50"
                >
                  Chỉnh sửa hồ sơ công khai
                </Link>
                <FinalistStatusForms finalistId={item.id} published={item.published} selected={selected} />
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
