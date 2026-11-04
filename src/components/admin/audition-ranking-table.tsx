"use client";

import Link from "next/link";
import { useState } from "react";
import { formatAuditionScorePair } from "@/server/domain/scoring";
import {
  AUDITION_MANUAL_TIE_LABEL,
  AUDITION_SCORE_GAP_LABEL,
  AUDITION_TOP_BAND_LABEL,
} from "@/server/domain/audition-ranking";
import type { AuditionRankingAdminRow } from "@/server/services/audition-admin-insights-service";
import { PreformattedCommentText } from "@/components/scoring/preformatted-comment-text";

const MISSING_FIELD_LABEL = "Chưa cập nhật";

function formatOptionalField(value: string | null | undefined) {
  const trimmed = value?.trim();
  return trimmed ? trimmed : MISSING_FIELD_LABEL;
}

function sheetStatusLabel(status: "none" | "draft" | "submitted") {
  if (status === "draft") return "Nháp";
  if (status === "submitted") return "Đã nộp";
  return "Chưa chấm";
}

function reviewCompletionLabel(completed: number, required: number) {
  if (completed >= required) return `${completed}/${required} đã chấm`;
  return `${completed}/${required} phiếu`;
}

export function AuditionRankingTable({ rows }: { rows: AuditionRankingAdminRow[] }) {
  const [openId, setOpenId] = useState<string | null>(null);

  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">Không có bài trong bộ lọc này.</p>;
  }

  return (
    <ul className="mt-1 space-y-2 text-sm">
      {rows.map((row) => {
        const expanded = openId === row.submissionId;
        const team = row.team;
        return (
          <li key={row.submissionId} className="rounded-lg border border-slate-200 bg-white">
            <div className="flex flex-col gap-2 p-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
                <button
                  type="button"
                  className="rounded border border-slate-300 px-2 py-0.5 text-xs"
                  aria-expanded={expanded}
                  onClick={() => setOpenId(expanded ? null : row.submissionId)}
                >
                  {expanded ? "Thu gọn" : "Chi tiết"}
                </button>
                <span className="font-medium tabular-nums">{row.rank ? `#${row.rank}` : "—"}</span>
                <Link href={row.submissionHref} className="font-mono font-medium text-sky-800 underline">
                  {row.code}
                </Link>
                <span className="hidden text-slate-400 sm:inline">·</span>
                <span className="font-medium text-slate-900">{team.teamName}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-slate-700">
                <span className="tabular-nums">
                  {row.aggregate ? formatAuditionScorePair(row.aggregate) : "chưa đủ 2 phiếu"}
                  {row.scoreSource === "ADMIN_NORMALIZED" ? (
                    <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-medium text-emerald-900">
                      Điểm chuẩn BTC
                    </span>
                  ) : null}
                </span>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700">
                  {reviewCompletionLabel(row.completedReviews, row.requiredReviewers)}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 px-3 pb-3 text-xs text-slate-600">
              <span>{team.institution}</span>
              <span>· {team.institutionProvinceOrCity}</span>
              <span className="flex flex-wrap gap-1">
                {row.needsScoreReview ? (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-amber-900">{AUDITION_SCORE_GAP_LABEL}</span>
                ) : null}
                {row.inTopReviewBand ? (
                  <span className="rounded-full bg-sky-100 px-2 py-0.5 text-sky-900">{AUDITION_TOP_BAND_LABEL}</span>
                ) : null}
                {row.needsManualTieDecision ? (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-rose-900">
                    {AUDITION_MANUAL_TIE_LABEL}
                  </span>
                ) : null}
              </span>
            </div>
            {expanded ? (
              <div className="border-t border-slate-100 bg-slate-50 p-3 text-xs">
                <section className="mb-4 rounded-lg border border-slate-200 bg-white p-3">
                  <h3 className="text-sm font-semibold text-slate-900">Thông tin đội thi</h3>
                  <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-500">Tên đội</dt>
                      <dd className="font-medium">{team.teamName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Mã đội</dt>
                      <dd className="font-mono">{team.teamCode}</dd>
                    </div>
                    <div className="sm:col-span-2">
                      <dt className="text-slate-500">Tên đề tài/sản phẩm</dt>
                      <dd>{formatOptionalField(team.submissionTitle)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Trường/đơn vị</dt>
                      <dd>{team.institution}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Tỉnh/thành (trường)</dt>
                      <dd>{team.institutionProvinceOrCity}</dd>
                    </div>
                    {team.participantProvinceOrCity &&
                    team.participantProvinceOrCity !== team.institutionProvinceOrCity ? (
                      <div>
                        <dt className="text-slate-500">Tỉnh/thành đăng ký (thí sinh)</dt>
                        <dd>{team.participantProvinceOrCity}</dd>
                      </div>
                    ) : null}
                    <div>
                      <dt className="text-slate-500">Trưởng nhóm</dt>
                      <dd>{team.leaderName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Email trưởng nhóm</dt>
                      <dd>{formatOptionalField(team.leaderEmail)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">SĐT trưởng nhóm</dt>
                      <dd>{formatOptionalField(team.leaderPhone)}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Trạng thái hồ sơ</dt>
                      <dd>{team.registrationStatusLabel}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-500">Trạng thái bài nộp</dt>
                      <dd>{team.submissionStatusLabel ?? "Chưa cập nhật"}</dd>
                    </div>
                  </dl>
                  {team.members.length > 0 ? (
                    <div className="mt-3">
                      <p className="font-medium text-slate-700">Thành viên</p>
                      <ul className="mt-1 space-y-1">
                        {team.members.map((member) => (
                          <li key={`${member.email}-${member.roleLabel}`} className="text-slate-700">
                            <span className="font-medium">{member.name}</span>
                            <span className="text-slate-500"> · {member.roleLabel}</span>
                            <span className="text-slate-500"> · {member.institution}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <p className="mt-3 flex flex-wrap gap-3">
                    <Link href={team.registrationHref} className="font-medium text-sky-800 underline">
                      Mở hồ sơ đăng ký
                    </Link>
                    <Link href={row.submissionHref} className="font-medium text-sky-800 underline">
                      Mở bài nộp chi tiết
                    </Link>
                  </p>
                </section>

                {row.scoreGapOutOfTen ? (
                  <p className="mb-2 text-slate-700">
                    Chênh lệch 2 reviewer: <strong>{row.scoreGapOutOfTen}</strong>/10 (trên thang 10)
                  </p>
                ) : (
                  <p className="mb-2 text-slate-500">Chưa có đủ 2 phiếu đã nộp để tính chênh lệch.</p>
                )}
                <div className="grid gap-3 md:grid-cols-2">
                  {row.reviewers.map((reviewer) => (
                    <div key={reviewer.assignmentId} className="rounded-lg border border-slate-200 bg-white p-3">
                      <p className="font-semibold">
                        Reviewer {reviewer.slot}: {reviewer.reviewerLabel}
                      </p>
                      <p className="mt-1 text-slate-600">
                        Trạng thái: {sheetStatusLabel(reviewer.sheetStatus)} · {reviewer.assignmentStatus} ·{" "}
                        {reviewer.submittedAttemptCount} lượt nộp
                      </p>
                      <p className="mt-1">Tổng: {reviewer.totalNormalized ?? "—"}</p>
                      <ul className="mt-2 space-y-1">
                        {reviewer.criteria.map((c) => (
                          <li key={c.titleVi}>
                            {c.titleVi} ({c.weight}%): {c.rawScore ?? "—"}
                          </li>
                        ))}
                      </ul>
                      {reviewer.overallCommentPreview ? (
                        <div className="mt-2 text-slate-700">
                          <span>Nhận xét: </span>
                          <PreformattedCommentText as="span">{reviewer.overallCommentPreview}</PreformattedCommentText>
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
                <p className="mt-3">
                  <Link href={row.submissionHref} className="font-medium text-sky-800 underline">
                    Xem nhận xét đầy đủ &amp; lịch sử phiếu
                  </Link>
                </p>
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
