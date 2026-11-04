import type { MatchSessionResultStatus, MatchStatus } from "@prisma/client";

export const REOPEN_NEXT_SESSION_BLOCKED_MESSAGE =
  "Không thể mở lại kết quả vì vòng kế tiếp đã bắt đầu.";

const NEXT_ROUND_STARTED_STATUSES: ReadonlySet<MatchStatus> = new Set([
  "READY",
  "SPRINT",
  "PITCH",
  "SCORING",
  "VERDICT",
  "LOCKED",
  "COMPLETED",
  "PUBLISHED",
  "NEEDS_VERDICT",
  "TIE_REVIEW",
  "CHECK_IN",
]);

const NEXT_ROUND_IDLE_STATUSES: ReadonlySet<MatchStatus> = new Set(["DRAFT", "SCHEDULED"]);

export function assertNextSessionAllowsReopen(params: {
  nextSession: {
    status: MatchStatus;
    resultStatus: MatchSessionResultStatus;
    participantCount: number;
  } | null;
  hasJudgeScores: boolean;
  hasSubmittedJudgeAssignment: boolean;
}): void {
  const next = params.nextSession;
  if (!next) {
    return;
  }
  if (next.resultStatus === "FINALIZED" || next.resultStatus === "PUBLISHED") {
    throw new Error(REOPEN_NEXT_SESSION_BLOCKED_MESSAGE);
  }
  if (params.hasJudgeScores || params.hasSubmittedJudgeAssignment) {
    throw new Error(REOPEN_NEXT_SESSION_BLOCKED_MESSAGE);
  }
  if (NEXT_ROUND_STARTED_STATUSES.has(next.status)) {
    throw new Error(REOPEN_NEXT_SESSION_BLOCKED_MESSAGE);
  }
  if (next.participantCount > 0 && !NEXT_ROUND_IDLE_STATUSES.has(next.status)) {
    throw new Error(REOPEN_NEXT_SESSION_BLOCKED_MESSAGE);
  }
}
