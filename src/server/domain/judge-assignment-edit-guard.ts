import type { ReviewStatus } from "@prisma/client";

const JUDGING_OPEN_STATUSES = new Set(["SCORING", "VERDICT"]);

/**
 * Judge score edits are allowed only when the assignment is not in a submitted/locked state,
 * or when an admin explicitly reopened judging (REOPENED) while the match is in SCORING/VERDICT.
 * SUBMITTED is always immutable — reopening finalization or having snapshots does not bypass this.
 */
export function judgeAssignmentAllowsScoreEdits(params: {
  assignmentStatus: ReviewStatus;
  matchStatus: string;
}): boolean {
  if (params.assignmentStatus === "SUBMITTED" || params.assignmentStatus === "LOCKED") {
    return false;
  }
  if (params.assignmentStatus === "REOPENED") {
    return JUDGING_OPEN_STATUSES.has(params.matchStatus);
  }
  return true;
}
