/** Statuses a submitted audition can be in after BTC starts review. DRAFT is never included. */
export const AUDITION_REVIEW_PIPELINE = ["SUBMITTED", "UNDER_REVIEW", "SCORED", "LOCKED"] as const;

export const AUDITION_EXCLUDED_REGISTRATION_STATUSES = ["INELIGIBLE", "WITHDRAWN"] as const;

export type AuditionEligibilityInput = {
  status: string;
  deletedAt?: Date | null;
  currentVersionId: string | null;
  registrationStatus: string;
};

export function isAuditionAssignmentEligible(input: AuditionEligibilityInput): boolean {
  if (input.deletedAt) return false;
  if (!input.currentVersionId) return false;
  if ((AUDITION_EXCLUDED_REGISTRATION_STATUSES as readonly string[]).includes(input.registrationStatus)) {
    return false;
  }
  return (AUDITION_REVIEW_PIPELINE as readonly string[]).includes(input.status);
}

export function assertExactlyTwoDistinctReviewers(reviewerIds: readonly string[]) {
  if (new Set(reviewerIds).size !== 2) {
    throw new Error("Mỗi bài phải có đúng 2 reviewer khác nhau.");
  }
}

export function auditionScoringClosedMessage(reviewEnabled: boolean): string | null {
  if (reviewEnabled) return null;
  return "BTC đã khóa chấm Audition. Chỉ xem phiếu, không lưu hoặc nộp được.";
}
