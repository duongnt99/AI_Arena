/** Pure import rules for reviewer score Excel (unit-testable, no DB). */

export function reviewerImportBlockReason(input: {
  reviewEnabled: boolean;
  assignmentStatus: string;
  hasActiveDraft: boolean;
}): string | null {
  if (!input.reviewEnabled) {
    return "BTC đã tạm khóa chấm điểm.";
  }
  if (input.assignmentStatus === "DECLINED") {
    return "Phân công đã bị thu hồi.";
  }
  if (input.assignmentStatus === "LOCKED" && !input.hasActiveDraft) {
    return "Phiếu chấm đã khóa.";
  }
  if (input.assignmentStatus === "SUBMITTED" && !input.hasActiveDraft) {
    return "Phiếu đã nộp. Dùng Chấm lại trên web nếu còn lượt.";
  }
  return null;
}

export type ReviewerImportRowAction = "skip" | "create" | "update" | "unchanged" | "error";

export function resolveReviewerImportRowAction(input: {
  errors: string[];
  allEmpty: boolean;
  hasAssignment: boolean;
  matchesDraft: boolean;
  hasDraft: boolean;
}): ReviewerImportRowAction {
  if (input.allEmpty) return "skip";
  if (input.errors.length > 0) return "error";
  if (!input.hasAssignment) return "error";
  if (input.matchesDraft) return "unchanged";
  if (input.hasDraft) return "update";
  return "create";
}
