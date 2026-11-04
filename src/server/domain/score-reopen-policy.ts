/** Pure rules for admin score-sheet reopen (unit-testable). */

export const AUDITION_RESULTS_PUBLISHED_REOPEN_MESSAGE =
  "Danh sách chung kết đã công bố — không mở lại phiếu Audition qua luồng thường.";

export const FINALS_RESULT_PUBLISHED_REOPEN_MESSAGE =
  "Kết quả session đã công bố — không mở lại phiếu chấm.";

export const FINALS_MATCH_NOT_JUDGING_MESSAGE =
  "Chỉ mở lại phiếu khi trận/session đang SCORING hoặc VERDICT.";

export function assertAuditionReviewAdminReopenState(input: {
  assignmentStatus: string;
  hasActiveDraft: boolean;
  hasSubmittedAttempt: boolean;
  auditionResultsPublished: boolean;
}): void {
  if (input.auditionResultsPublished) {
    throw new Error(AUDITION_RESULTS_PUBLISHED_REOPEN_MESSAGE);
  }
  if (input.assignmentStatus === "DECLINED") {
    throw new Error("Phân công đã bị thu hồi.");
  }
  if (input.hasActiveDraft) {
    throw new Error("Reviewer đang có bản nháp — không mở lại.");
  }
  if (!input.hasSubmittedAttempt) {
    throw new Error("Chưa có phiếu đã nộp để mở lại.");
  }
  if (input.assignmentStatus !== "SUBMITTED" && input.assignmentStatus !== "LOCKED") {
    throw new Error("Chỉ mở lại phiếu đã nộp hoặc đã khóa.");
  }
}

export function assertJudgeScoreAdminReopenState(input: {
  judgeScoreStatus: string;
  matchStatus: string;
  sessionResultStatus: string;
}): void {
  if (input.sessionResultStatus === "PUBLISHED") {
    throw new Error(FINALS_RESULT_PUBLISHED_REOPEN_MESSAGE);
  }
  if (!["SCORING", "VERDICT"].includes(input.matchStatus)) {
    throw new Error(FINALS_MATCH_NOT_JUDGING_MESSAGE);
  }
  if (input.judgeScoreStatus !== "SUBMITTED") {
    throw new Error("Chỉ mở lại phiếu đã nộp.");
  }
}

export function reviewSubmitBypassesAttemptLimit(input: {
  reopenedAt: Date | null;
  hasActiveDraft: boolean;
}): boolean {
  return Boolean(input.reopenedAt && input.hasActiveDraft);
}

export function reviewDraftEditsAllowed(input: {
  assignmentStatus: string;
  hasActiveDraft: boolean;
}): boolean {
  if (input.assignmentStatus === "LOCKED") {
    return input.hasActiveDraft;
  }
  if (input.assignmentStatus === "SUBMITTED") {
    return input.hasActiveDraft;
  }
  return input.assignmentStatus !== "DECLINED";
}

export function auditionReviewAdminReopenEligibility(input: {
  hasPermission: boolean;
  assignmentStatus: string;
  hasActiveDraft: boolean;
  hasSubmittedAttempt: boolean;
  auditionResultsPublished: boolean;
}): { canAdminReopen: boolean; reopenBlockReason: string | null } {
  if (!input.hasPermission) {
    return { canAdminReopen: false, reopenBlockReason: null };
  }
  try {
    assertAuditionReviewAdminReopenState({
      assignmentStatus: input.assignmentStatus,
      hasActiveDraft: input.hasActiveDraft,
      hasSubmittedAttempt: input.hasSubmittedAttempt,
      auditionResultsPublished: input.auditionResultsPublished,
    });
    return { canAdminReopen: true, reopenBlockReason: null };
  } catch (error) {
    return {
      canAdminReopen: false,
      reopenBlockReason: error instanceof Error ? error.message : "Không mở lại được.",
    };
  }
}

export function judgeScoreAdminReopenEligibility(input: {
  hasPermission: boolean;
  judgeScoreStatus: string;
  matchStatus: string;
  sessionResultStatus: string;
}): { canAdminReopen: boolean; reopenBlockReason: string | null } {
  if (!input.hasPermission) {
    return { canAdminReopen: false, reopenBlockReason: null };
  }
  try {
    assertJudgeScoreAdminReopenState({
      judgeScoreStatus: input.judgeScoreStatus,
      matchStatus: input.matchStatus,
      sessionResultStatus: input.sessionResultStatus,
    });
    return { canAdminReopen: true, reopenBlockReason: null };
  } catch (error) {
    return {
      canAdminReopen: false,
      reopenBlockReason: error instanceof Error ? error.message : "Không mở lại được.",
    };
  }
}
