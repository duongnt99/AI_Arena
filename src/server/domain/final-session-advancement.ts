/** Idempotent planning for copying qualified finalists into the next GROUP_RANKING session. */

export type NextSessionParticipantPlan = "skip" | "create" | "noop" | "replace" | "conflict";

function sortedKey(ids: string[]): string {
  return [...ids].sort().join("\0");
}

export function planNextSessionParticipantSync(params: {
  existingFinalistIds: string[];
  qualifiedFinalistIds: string[];
  nextHasJudgeScores: boolean;
  nextResultStatus: string;
}): NextSessionParticipantPlan {
  const expected = params.qualifiedFinalistIds.filter(Boolean);
  if (expected.length === 0) return "skip";
  const existing = params.existingFinalistIds;
  if (existing.length === 0) return "create";
  if (sortedKey(existing) === sortedKey(expected)) return "noop";
  if (params.nextHasJudgeScores) return "conflict";
  if (params.nextResultStatus === "PUBLISHED" || params.nextResultStatus === "FINALIZED") {
    return "conflict";
  }
  return "replace";
}

export function nextSessionParticipantConflictMessage(nextMatchCode: string | null): string {
  return `Phiên kế (${nextMatchCode ?? "?"}) đã có danh sách đội khác hoặc dữ liệu chấm — Admin cần xử lý thủ công, hệ thống không ghi đè.`;
}
