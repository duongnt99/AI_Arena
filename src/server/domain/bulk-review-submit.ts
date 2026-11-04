import {
  computeReviewTotalNormalized,
  getActiveDraftReview,
  hasSubmissionAttemptsRemaining,
  reviewCommentRejection,
  validateReviewDraftItems,
  type ReviewCriterionRule,
} from "@/server/domain/review-scoring";
import {
  reviewDraftEditsAllowed,
  reviewSubmitBypassesAttemptLimit,
} from "@/server/domain/score-reopen-policy";
import { auditionScoringClosedMessage } from "@/server/domain/audition-eligibility";

export type BulkSubmitCriterionRule = ReviewCriterionRule & { weight: string };

export type BulkSubmitBucket = "eligible" | "invalid" | "already_submitted" | "locked";

export type BulkSubmitClassification = {
  bucket: BulkSubmitBucket;
  reasons: string[];
  expectedTotal: string | null;
};

type ReviewLike = {
  status: "DRAFT" | "SUBMITTED";
  attemptNumber: number;
  overallComment: string;
  items: Array<{ criterionId: string; rawScore: { toString(): string } | string }>;
};

export function classifyReviewAssignmentForBulkSubmit(input: {
  reviewEnabled: boolean;
  assignmentStatus: string;
  submittedAttemptCount: number;
  submissionLimit: number;
  reopenedAt: Date | null;
  reviews: ReviewLike[];
  criteria: BulkSubmitCriterionRule[];
  requireReviewComment: boolean;
}): BulkSubmitClassification {
  const closed = auditionScoringClosedMessage(input.reviewEnabled);
  if (closed) {
    return { bucket: "locked", reasons: [closed], expectedTotal: null };
  }
  if (input.assignmentStatus === "DECLINED") {
    return { bucket: "locked", reasons: ["Phân công đã bị thu hồi."], expectedTotal: null };
  }

  const activeDraft = getActiveDraftReview(input.reviews);
  if (!activeDraft) {
    if (input.submittedAttemptCount > 0 && !input.reopenedAt) {
      return {
        bucket: "already_submitted",
        reasons: ["Phiếu đã nộp — không có bản nháp đang chỉnh."],
        expectedTotal: null,
      };
    }
    if (input.assignmentStatus === "LOCKED") {
      return { bucket: "locked", reasons: ["Đánh giá đã bị khóa."], expectedTotal: null };
    }
    return { bucket: "invalid", reasons: ["Chưa có bản nháp để nộp."], expectedTotal: null };
  }

  if (
    !reviewDraftEditsAllowed({
      assignmentStatus: input.assignmentStatus,
      hasActiveDraft: true,
    })
  ) {
    return { bucket: "locked", reasons: ["Đánh giá đã bị khóa."], expectedTotal: null };
  }

  const adminReopenCycle = reviewSubmitBypassesAttemptLimit({
    reopenedAt: input.reopenedAt,
    hasActiveDraft: true,
  });
  if (
    !adminReopenCycle &&
    !hasSubmissionAttemptsRemaining(input.submittedAttemptCount, input.submissionLimit)
  ) {
    return { bucket: "locked", reasons: ["Đã dùng hết số lượt nộp đánh giá."], expectedTotal: null };
  }

  const reasons: string[] = [];
  if (activeDraft.items.length !== input.criteria.length) {
    reasons.push("Cần chấm đủ các tiêu chí trước khi nộp.");
  }
  const draftItems = activeDraft.items.map((item) => ({
    criterionId: item.criterionId,
    rawScore: typeof item.rawScore === "string" ? item.rawScore : item.rawScore.toString(),
  }));
  const fieldErrors = validateReviewDraftItems(draftItems, input.criteria);
  for (const err of fieldErrors) {
    reasons.push(err.message);
  }
  const commentError = reviewCommentRejection(input.requireReviewComment, activeDraft.overallComment);
  if (commentError) reasons.push(commentError);

  if (reasons.length > 0) {
    return { bucket: "invalid", reasons, expectedTotal: null };
  }

  let expectedTotal: string | null = null;
  try {
    expectedTotal = computeReviewTotalNormalized(draftItems, input.criteria).toFixed(2);
  } catch {
    return { bucket: "invalid", reasons: ["Dữ liệu điểm không hợp lệ."], expectedTotal: null };
  }

  return { bucket: "eligible", reasons: [], expectedTotal };
}
