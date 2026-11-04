import Decimal from "decimal.js";
import { AUDITION_SCORE_REVIEW_GAP } from "@/server/domain/audition-ranking";
import { formatScoreOutOfTen } from "@/server/domain/scoring";

export type CalibrationCriterionSnapshot = {
  criterionId: string;
  code: string;
  titleVi: string;
  weight: string;
  maxScore: string;
  rawScore: string;
};

/** Interactive transaction budget for bulk snapshot + reopen (~270 assignments). */
export const AUDITION_CALIBRATION_BULK_OPEN_TX_TIMEOUT_MS = 120_000;
export const AUDITION_CALIBRATION_BULK_OPEN_TX_MAX_WAIT_MS = 15_000;
export const AUDITION_CALIBRATION_SNAPSHOT_CREATE_CHUNK = 250;

export const AUDITION_CALIBRATION_BULK_OPEN_CONFIRM = "HIEU_CHINH";
export const AUDITION_CALIBRATION_CLOSE_CONFIRM = "KET_THUC_HIEU_CHINH";

export function assessAuditionCalibrationCloseEligibility(input: {
  hasActiveRun: boolean;
  gateReady: boolean;
  completeCount: number;
  eligibleCount: number;
}): { canClose: boolean; blockedReason: string | null } {
  if (!input.hasActiveRun) {
    return { canClose: false, blockedReason: "Không có đợt hiệu chỉnh ACTIVE." };
  }
  if (!input.gateReady) {
    return {
      canClose: false,
      blockedReason: `Chưa đủ 2 phiếu SUBMITTED hợp lệ trên toàn bộ bài eligible (${input.completeCount}/${input.eligibleCount}).`,
    };
  }
  return { canClose: true, blockedReason: null };
}

export type CalibrationAttemptSnapshotPayload = {
  reviewAssignmentId: string;
  submissionId: string;
  reviewerId: string;
  reviewerEmail: string;
  reviewerName: string;
  attemptNumber: number;
  totalNormalized: string;
  totalOutOfTen: string;
  overallComment: string;
  criteria: CalibrationCriterionSnapshot[];
};

export function gapOutOfTenFromTotals(totalA: string, totalB: string): string {
  const a = new Decimal(totalA);
  const b = new Decimal(totalB);
  return formatScoreOutOfTen(a.minus(b).abs().toString());
}

export function needsScoreGapReviewFromTotals(totalA: string, totalB: string): boolean {
  const a = new Decimal(totalA);
  const b = new Decimal(totalB);
  return a.minus(b).abs().gte(AUDITION_SCORE_REVIEW_GAP);
}

export function calibrationStatusLabel(input: {
  hasActiveRun: boolean;
  selfHasDraft: boolean;
  selfSubmittedAfterRun: boolean;
  peerSubmittedAfterRun: boolean;
}): string {
  if (!input.hasActiveRun) return "Chưa mở hiệu chỉnh";
  if (input.selfHasDraft) return "Đang hiệu chỉnh (nháp)";
  if (input.selfSubmittedAfterRun && input.peerSubmittedAfterRun) return "Đã nộp lại (cả hai)";
  if (input.selfSubmittedAfterRun) return "Đã nộp lại — chờ reviewer còn lại";
  return "Đang mở hiệu chỉnh";
}
