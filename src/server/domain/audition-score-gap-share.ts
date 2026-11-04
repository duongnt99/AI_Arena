import type { AuditionRankRow } from "@/server/domain/audition-ranking";
import { AUDITION_SCORE_GAP_LABEL } from "@/server/domain/audition-ranking";
import { toAuditionSubmissionCode } from "@/server/domain/audition-submission-code";

export const AUDITION_GAP_STATUS_LABEL = "Chênh lệch ≥ 3.0/10";

export const AUDITION_GAP_SHARE_NOTE =
  "Hai phiếu chấm đã nộp chính thức; chênh lệch tổng điểm đạt ngưỡng rà soát BTC/BGK. Chỉnh sửa điểm qua workflow mở lại phiếu trên hệ thống.";

export const AUDITION_GAP_SHARE_HEADERS = [
  "STT",
  "Mã bài AUD",
  "Họ tên Reviewer 1",
  "Email Reviewer 1",
  "Họ tên Reviewer 2",
  "Email Reviewer 2",
  "Trạng thái chênh lệch ≥ 3.0/10",
  "Ghi chú rà soát",
  "Thời điểm cập nhật",
] as const;

export type AuditionGapReviewerSlot = {
  fullName: string;
  email: string;
};

export type AuditionScoreGapShareRow = {
  stt: number;
  audCode: string;
  reviewer1: AuditionGapReviewerSlot;
  reviewer2: AuditionGapReviewerSlot;
  gapStatusLabel: string;
  reviewNote: string;
  updatedAtLabel: string;
};

export function reviewerDisplayName(user: { name: string | null; email: string }): string {
  const name = user.name?.trim();
  return name || user.email;
}

export function isAuditionGapShareCandidate(row: AuditionRankRow): boolean {
  return row.needsScoreReview && row.completedReviews === 2 && Boolean(row.scoreGap);
}

export function buildAuditionScoreGapShareRows(
  ranking: AuditionRankRow[],
  reviewerBySubmission: Map<string, [AuditionGapReviewerSlot, AuditionGapReviewerSlot]>,
  updatedAt: Date,
): AuditionScoreGapShareRow[] {
  const updatedAtLabel = updatedAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  const candidates = ranking
    .filter(isAuditionGapShareCandidate)
    .sort((a, b) => a.submissionId.localeCompare(b.submissionId));

  return candidates.map((row, index) => {
    const reviewers = reviewerBySubmission.get(row.submissionId);
    if (!reviewers) {
      throw new Error(`Missing reviewer assignments for submission ${row.submissionId}`);
    }
    return {
      stt: index + 1,
      audCode: toAuditionSubmissionCode(row.submissionId),
      reviewer1: reviewers[0],
      reviewer2: reviewers[1],
      gapStatusLabel: AUDITION_GAP_STATUS_LABEL,
      reviewNote: AUDITION_GAP_SHARE_NOTE,
      updatedAtLabel,
    };
  });
}

export function auditionGapShareRowsToMatrix(rows: AuditionScoreGapShareRow[]): string[][] {
  return [
    [...AUDITION_GAP_SHARE_HEADERS],
    ...rows.map((row) => [
      String(row.stt),
      row.audCode,
      row.reviewer1.fullName,
      row.reviewer1.email,
      row.reviewer2.fullName,
      row.reviewer2.email,
      row.gapStatusLabel,
      row.reviewNote,
      row.updatedAtLabel,
    ]),
  ];
}

const FORBIDDEN_GAP_EXPORT_FIELD_FRAGMENTS = [
  "team",
  "registration",
  "institution",
  "rank",
  "aggregate",
  "feasibility",
  "creativity",
  "rawscore",
  "totalnormalized",
  "participant",
];

/** Blocks team/rank/score leaks; reviewer identity is allowed for BTC/BGK sharing. */
export function assertAuditionGapShareRowShape(row: Record<string, unknown>) {
  for (const key of Object.keys(row)) {
    const lower = key.toLowerCase();
    if (FORBIDDEN_GAP_EXPORT_FIELD_FRAGMENTS.some((part) => lower.includes(part))) {
      throw new Error(`Gap share row contains forbidden field: ${key}`);
    }
  }
}
