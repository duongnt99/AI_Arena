import type { MatchStatus } from "@prisma/client";

const PARTICIPANT_PROBLEM_VISIBLE_STATUSES: ReadonlySet<MatchStatus> = new Set([
  "SPRINT",
  "PITCH",
  "SCORING",
  "VERDICT",
  "TIE_REVIEW",
  "NEEDS_VERDICT",
  "COMPLETED",
  "PUBLISHED",
]);

export function isParticipantProblemVisible(status: MatchStatus): boolean {
  return PARTICIPANT_PROBLEM_VISIBLE_STATUSES.has(status);
}
