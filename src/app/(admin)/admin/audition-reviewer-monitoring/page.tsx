import Link from "next/link";
import { requirePermission } from "@/lib/auth/guards";
import { Card } from "@/components/ui/form";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  listReviewerAssignmentMonitoring,
  listReviewerMonitoringSummaries,
} from "@/server/services/audition-admin-insights-service";
import { reviewAttemptUsageLabel } from "@/server/domain/review-scoring";
import { AuditionGapSharePanel } from "@/components/admin/audition-gap-share-panel";
import { PreformattedCommentText } from "@/components/scoring/preformatted-comment-text";
import { AuditionCalibrationBulkPanel } from "@/components/admin/audition-calibration-bulk-panel";
import { AuditionOfficialScoresPanel } from "@/components/admin/audition-official-scores-panel";
import { assessAuditionOfficialExportGate } from "@/server/services/audition-official-export-service";
import { hasActiveAuditionAdminNormalizedBatch } from "@/server/services/audition-admin-normalized-repository";
import {
  getActiveAuditionScoreCalibrationRun,
  previewAuditionScoreCalibrationClose,
} from "@/server/services/audition-score-calibration-service";
import { getGoogleSheetsRuntimeInfo } from "@/server/integrations/google-sheets/config";
import { loadAuditionScoreGapShareRows } from "@/server/services/audition-score-gap-export-service";

const PAGE_SIZE = 25;

function sheetLabel(status: "not_started" | "draft" | "submitted") {
  if (status === "draft") return "Đang nháp";
  if (status === "submitted") return "Đã nộp";
  return "Chưa chấm";
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    status?: string;
    reviewerId?: string;
    detailQ?: string;
    detailStatus?: string;
    page?: string;
  }>;
}) {
  await requirePermission("review:assign");
  const params = await searchParams;
  const competition = await getProductionCompetition();
  if (!competition) {
    return <p className="text-sm text-slate-600">Chưa có cuộc thi production.</p>;
  }

  const statusFilter =
    params.status === "not_started" || params.status === "draft" || params.status === "submitted"
      ? params.status
      : "all";
  const [summaries, gapRows, sheetsRuntime, officialGate, hasNormalized, activeCalibration] =
    await Promise.all([
    listReviewerMonitoringSummaries(competition.id, {
      q: params.q,
      status: statusFilter,
    }),
    loadAuditionScoreGapShareRows(competition.id),
    Promise.resolve(getGoogleSheetsRuntimeInfo()),
    assessAuditionOfficialExportGate(competition.id),
    hasActiveAuditionAdminNormalizedBatch(competition.id),
    getActiveAuditionScoreCalibrationRun(competition.id),
  ]);
  const calibrationClosePreview = activeCalibration
    ? await previewAuditionScoreCalibrationClose(competition.id)
    : null;

  const reviewerId = params.reviewerId?.trim() ?? "";
  const detailStatus =
    params.detailStatus === "not_started" ||
    params.detailStatus === "draft" ||
    params.detailStatus === "submitted"
      ? params.detailStatus
      : "all";
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const detail = reviewerId
    ? await listReviewerAssignmentMonitoring({
        competitionId: competition.id,
        reviewerId,
        q: params.detailQ,
        status: detailStatus,
        page,
        pageSize: PAGE_SIZE,
      })
    : null;
  const totalPages = detail ? Math.max(1, Math.ceil(detail.total / PAGE_SIZE)) : 1;

  function href(next: Record<string, string | undefined>) {
    const merged = { ...params, ...next };
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(merged)) {
      if (value) search.set(key, value);
    }
    const q = search.toString();
    return q ? `/admin/audition-reviewer-monitoring?${q}` : "/admin/audition-reviewer-monitoring";
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="display text-3xl">Theo dõi chấm Audition theo Reviewer</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Tổng quan tiến độ chấm theo reviewer. Chọn một reviewer để xem từng bài phân công, đối chiếu với reviewer
          còn lại trên cùng bài nộp.
        </p>
      </div>

      <AuditionGapSharePanel gapCount={gapRows.length} sheets={sheetsRuntime} />

      <AuditionCalibrationBulkPanel
        sheetsConfigured={sheetsRuntime.configured}
        initialClosePreview={calibrationClosePreview}
      />

      <AuditionOfficialScoresPanel
        gate={officialGate}
        hasActiveNormalized={hasNormalized}
        hasActiveCalibration={Boolean(activeCalibration)}
      />

      <Card>
        <h2 className="font-semibold">Tìm reviewer</h2>
        <form className="mt-3 flex flex-wrap gap-2" method="get">
          <input
            name="q"
            placeholder="Tên hoặc email"
            className="rounded border border-slate-300 px-3 py-2 text-sm"
            defaultValue={params.q ?? ""}
          />
          <select
            name="status"
            className="rounded border border-slate-300 px-3 py-2 text-sm"
            defaultValue={statusFilter}
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="not_started">Còn bài chưa chấm</option>
            <option value="draft">Còn bài nháp</option>
            <option value="submitted">Có bài đã nộp</option>
          </select>
          <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Lọc</button>
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="border-b text-slate-600">
                <th className="p-2">Reviewer</th>
                <th className="p-2">Phân công</th>
                <th className="p-2">Chưa chấm</th>
                <th className="p-2">Nháp</th>
                <th className="p-2">Đã nộp</th>
                <th className="p-2">Tiến độ</th>
              </tr>
            </thead>
            <tbody>
              {summaries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-3 text-slate-500">Không có reviewer phù hợp.</td>
                </tr>
              ) : null}
              {summaries.map((row) => (
                <tr key={row.reviewerId} className="border-b border-slate-100">
                  <td className="p-2">
                    <Link
                      href={href({ reviewerId: row.reviewerId, page: undefined, detailQ: undefined, detailStatus: undefined })}
                      className="font-medium text-sky-800 underline"
                    >
                      {row.reviewerName}
                    </Link>
                    <p className="text-xs text-slate-500">{row.reviewerEmail}</p>
                  </td>
                  <td className="p-2">{row.assigned}</td>
                  <td className="p-2">{row.notStarted}</td>
                  <td className="p-2">{row.draft}</td>
                  <td className="p-2">{row.submitted}</td>
                  <td className="p-2">{row.progressPercent}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {reviewerId && detail ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Bài phân công</h2>
            <Link href={href({ reviewerId: undefined, page: undefined, detailQ: undefined, detailStatus: undefined })} className="text-sm text-slate-600 underline">
              Đóng chi tiết
            </Link>
          </div>
          <form className="mt-3 flex flex-wrap gap-2" method="get">
            <input type="hidden" name="reviewerId" value={reviewerId} />
            <input type="hidden" name="q" value={params.q ?? ""} />
            <input type="hidden" name="status" value={statusFilter} />
            <input
              name="detailQ"
              placeholder="Mã AUD / đội"
              className="rounded border border-slate-300 px-3 py-2 text-sm"
              defaultValue={params.detailQ ?? ""}
            />
            <select
              name="detailStatus"
              className="rounded border border-slate-300 px-3 py-2 text-sm"
              defaultValue={detailStatus}
            >
              <option value="all">Tất cả</option>
              <option value="not_started">Chưa chấm</option>
              <option value="draft">Nháp</option>
              <option value="submitted">Đã nộp</option>
            </select>
            <button type="submit" className="rounded bg-slate-900 px-4 py-2 text-sm text-white">Lọc bài</button>
          </form>

          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-left text-xs">
              <thead>
                <tr className="border-b text-slate-600">
                  <th className="p-2">AUD</th>
                  <th className="p-2">Đội</th>
                  <th className="p-2">Điểm tiêu chí</th>
                  <th className="p-2">Tổng</th>
                  <th className="p-2">Trạng thái</th>
                  <th className="p-2">Lượt nộp</th>
                  <th className="p-2">Ngày chấm</th>
                  <th className="p-2">Đối chiếu</th>
                  <th className="p-2">Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {detail.rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="p-3 text-slate-500">Không có bài trong bộ lọc.</td>
                  </tr>
                ) : null}
                {detail.rows.map((row) => (
                  <tr key={row.assignmentId} className="border-b border-slate-100 align-top">
                    <td className="p-2 font-mono">{row.audCode}</td>
                    <td className="p-2">
                      <span className="font-medium">{row.teamCode}</span>
                      <p className="text-slate-500">{row.teamLabel}</p>
                    </td>
                    <td className="p-2">
                      <ul>
                        {row.criteriaScores.map((c) => (
                          <li key={c.titleVi}>{c.titleVi} ({c.weight}%): {c.rawScore ?? "—"}</li>
                        ))}
                      </ul>
                    </td>
                    <td className="p-2">{row.totalNormalized ?? "—"}</td>
                    <td className="p-2">{sheetLabel(row.sheetStatus)} · {row.assignmentStatus}</td>
                    <td className="p-2">
                      {reviewAttemptUsageLabel(row.submittedAttemptCount, row.submissionLimit)}
                    </td>
                    <td className="p-2">
                      {row.submittedAt ? new Date(row.submittedAt).toLocaleString("vi-VN") : "—"}
                    </td>
                    <td className="p-2">
                      <ul>
                        {row.peerReviewers.map((peer) => (
                          <li key={peer.slot}>
                            R{peer.slot}: {peer.reviewerLabel} — {peer.totalNormalized ?? sheetLabel(peer.sheetStatus)}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="p-2">
                      <Link href={row.submissionHref} className="text-sky-800 underline">Bài nộp</Link>
                      {row.overallComment ? (
                        <PreformattedCommentText className="mt-1 max-w-xs text-slate-600">
                          {row.overallComment}
                        </PreformattedCommentText>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {totalPages > 1 ? (
            <div className="mt-3 flex gap-2 text-sm">
              {page > 1 ? (
                <Link href={href({ reviewerId, page: String(page - 1), detailQ: params.detailQ, detailStatus: detailStatus })} className="underline">
                  Trước
                </Link>
              ) : null}
              <span>Trang {page}/{totalPages}</span>
              {page < totalPages ? (
                <Link href={href({ reviewerId, page: String(page + 1), detailQ: params.detailQ, detailStatus: detailStatus })} className="underline">
                  Sau
                </Link>
              ) : null}
            </div>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
