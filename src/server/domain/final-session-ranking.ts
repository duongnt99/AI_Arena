import Decimal from "decimal.js";
import { aggregateScores, toDecimal } from "@/server/domain/scoring";

export type FinalSessionJudgeScoreInput = {
  judgeId: string;
  finalistId: string;
  totalNormalized: string;
  tieBreakNormalized: string;
  status: string;
};

export type FinalSessionParticipantInput = {
  participantId: string;
  finalistId: string;
  displayOrder: number;
  status: string;
};

export type FinalSessionRankingRow = {
  participantId: string;
  finalistId: string;
  displayOrder: number;
  rank: number;
  aggregateScore: string;
  tieBreakScore: string;
  qualified: boolean;
  decisionType: "AUTO" | "TIEBREAK" | "MANUAL";
};

export type AggregateCutoffTieState = {
  needsVerdict: boolean;
  qualificationCount: number;
  remainingSlots: number;
  automaticQualifiedFinalistIds: string[];
  tieGroupFinalistIds: string[];
  automaticEliminatedFinalistIds: string[];
};

export type FinalSessionRankingResult = {
  rankings: FinalSessionRankingRow[];
  needsVerdict: boolean;
  qualifiedFinalistIds: string[];
  cutoffTie: AggregateCutoffTieState;
};

function average(values: string[]): Decimal {
  if (values.length === 0) {
    throw new Error("Không có điểm chấm để tính trung bình.");
  }
  return aggregateScores(values);
}

/** Display ordering: aggregate only (tie-break is reference-only, not for qualification). */
function compareForDisplay(
  left: { aggregateScore: Decimal; displayOrder: number; finalistId: string },
  right: { aggregateScore: Decimal; displayOrder: number; finalistId: string },
): number {
  if (left.aggregateScore.gt(right.aggregateScore)) return -1;
  if (left.aggregateScore.lt(right.aggregateScore)) return 1;
  return left.displayOrder - right.displayOrder || left.finalistId.localeCompare(right.finalistId, "vi");
}

function scoresEqual(a: Decimal, b: Decimal): boolean {
  return a.eq(b);
}

export function computeAggregateCutoffTie(
  scored: Array<{ finalistId: string; aggregateScore: Decimal }>,
  qualificationCount: number,
): AggregateCutoffTieState {
  const base: AggregateCutoffTieState = {
    needsVerdict: false,
    qualificationCount,
    remainingSlots: 0,
    automaticQualifiedFinalistIds: [],
    tieGroupFinalistIds: [],
    automaticEliminatedFinalistIds: [],
  };
  if (qualificationCount <= 0 || scored.length === 0) {
    base.automaticEliminatedFinalistIds = scored.map((row) => row.finalistId);
    return base;
  }

  const groups: Array<{ aggregate: Decimal; finalistIds: string[] }> = [];
  for (const row of scored) {
    const last = groups[groups.length - 1];
    if (last && scoresEqual(last.aggregate, row.aggregateScore)) {
      last.finalistIds.push(row.finalistId);
    } else {
      groups.push({ aggregate: row.aggregateScore, finalistIds: [row.finalistId] });
    }
  }

  let slots = qualificationCount;
  let needsVerdict = false;
  let tieGroup: string[] = [];
  let remainingSlots = 0;

  for (const group of groups) {
    if (needsVerdict) {
      base.automaticEliminatedFinalistIds.push(...group.finalistIds);
      continue;
    }
    if (slots <= 0) {
      base.automaticEliminatedFinalistIds.push(...group.finalistIds);
      continue;
    }
    if (group.finalistIds.length <= slots) {
      base.automaticQualifiedFinalistIds.push(...group.finalistIds);
      slots -= group.finalistIds.length;
      continue;
    }
    tieGroup = group.finalistIds;
    remainingSlots = slots;
    needsVerdict = true;
    slots = 0;
  }

  return {
    needsVerdict,
    qualificationCount,
    remainingSlots,
    automaticQualifiedFinalistIds: base.automaticQualifiedFinalistIds,
    tieGroupFinalistIds: tieGroup,
    automaticEliminatedFinalistIds: base.automaticEliminatedFinalistIds,
  };
}

export function assertManualQualifiedFinalistIds(params: {
  qualificationCount: number;
  cutoffTie: AggregateCutoffTieState;
  qualifiedFinalistIds: string[];
}): void {
  const { cutoffTie, qualifiedFinalistIds, qualificationCount } = params;
  if (!cutoffTie.needsVerdict) {
    throw new Error("Session không có nhóm hòa tại ranh giới đi tiếp.");
  }
  if (qualifiedFinalistIds.length !== qualificationCount) {
    throw new Error(`Cần chọn đúng ${qualificationCount} đội đi tiếp cho session này.`);
  }
  const auto = new Set(cutoffTie.automaticQualifiedFinalistIds);
  const tie = new Set(cutoffTie.tieGroupFinalistIds);
  const eliminated = new Set(cutoffTie.automaticEliminatedFinalistIds);

  for (const finalistId of cutoffTie.automaticQualifiedFinalistIds) {
    if (!qualifiedFinalistIds.includes(finalistId)) {
      throw new Error("Phải giữ tất cả đội đã chắc chắn đi tiếp theo tổng điểm.");
    }
  }

  const fromTie = qualifiedFinalistIds.filter((id) => tie.has(id));
  if (fromTie.length !== cutoffTie.remainingSlots) {
    throw new Error(
      `Cần chọn đúng ${cutoffTie.remainingSlots} đội trong nhóm hòa tại ranh giới đi tiếp.`,
    );
  }

  for (const finalistId of qualifiedFinalistIds) {
    if (eliminated.has(finalistId)) {
      throw new Error("Không thể chọn đội đã bị loại theo tổng điểm.");
    }
    if (!auto.has(finalistId) && !tie.has(finalistId)) {
      throw new Error("Danh sách đội đi tiếp không hợp lệ.");
    }
  }
}

export function buildParticipantScoreRows(params: {
  participants: FinalSessionParticipantInput[];
  judgeScores: FinalSessionJudgeScoreInput[];
}): Array<{
  participantId: string;
  finalistId: string;
  displayOrder: number;
  aggregateScore: Decimal;
  tieBreakScore: Decimal;
}> {
  const active = params.participants.filter((participant) => participant.status === "ACTIVE");
  return active.map((participant) => {
    const submitted = params.judgeScores.filter(
      (score) =>
        score.finalistId === participant.finalistId && score.status === "SUBMITTED",
    );
    return {
      participantId: participant.participantId,
      finalistId: participant.finalistId,
      displayOrder: participant.displayOrder,
      aggregateScore: average(submitted.map((score) => score.totalNormalized)),
      tieBreakScore: average(submitted.map((score) => score.tieBreakNormalized)),
    };
  });
}

export function rankFinalSessionParticipants(params: {
  participants: FinalSessionParticipantInput[];
  judgeScores: FinalSessionJudgeScoreInput[];
  qualificationCount: number;
  manualQualifiedFinalistIds?: string[];
}): FinalSessionRankingResult {
  const scored = buildParticipantScoreRows({
    participants: params.participants,
    judgeScores: params.judgeScores,
  }).sort(compareForDisplay);

  const qualificationCount = Math.max(0, params.qualificationCount);
  const cutoffTie = computeAggregateCutoffTie(scored, qualificationCount);

  if (params.manualQualifiedFinalistIds) {
    const manualSet = new Set(params.manualQualifiedFinalistIds);
    const rankings: FinalSessionRankingRow[] = scored.map((row, index) => ({
      participantId: row.participantId,
      finalistId: row.finalistId,
      displayOrder: row.displayOrder,
      rank: index + 1,
      aggregateScore: row.aggregateScore.toFixed(8),
      tieBreakScore: row.tieBreakScore.toFixed(8),
      qualified: manualSet.has(row.finalistId),
      decisionType: "MANUAL",
    }));
    return {
      rankings,
      needsVerdict: false,
      qualifiedFinalistIds: params.manualQualifiedFinalistIds,
      cutoffTie: { ...cutoffTie, needsVerdict: false },
    };
  }

  const needsVerdict = cutoffTie.needsVerdict;
  const autoQualified = new Set(cutoffTie.automaticQualifiedFinalistIds);

  const qualifiedFinalistIds = needsVerdict
    ? cutoffTie.automaticQualifiedFinalistIds
    : scored.slice(0, qualificationCount).map((row) => row.finalistId);

  const rankings: FinalSessionRankingRow[] = scored.map((row, index) => {
    const qualified = needsVerdict ? autoQualified.has(row.finalistId) : index < qualificationCount;
    return {
      participantId: row.participantId,
      finalistId: row.finalistId,
      displayOrder: row.displayOrder,
      rank: index + 1,
      aggregateScore: row.aggregateScore.toFixed(8),
      tieBreakScore: row.tieBreakScore.toFixed(8),
      qualified,
      decisionType: "AUTO",
    };
  });

  return { rankings, needsVerdict, qualifiedFinalistIds, cutoffTie };
}

export function sessionHasPendingJudgeScores(
  judgeAssignments: Array<{
    status: string;
    scores: Array<{ status: string }>;
  }>,
): boolean {
  return judgeAssignments.some(
    (assignment) =>
      assignment.status !== "SUBMITTED" ||
      assignment.scores.some((score) => score.status !== "SUBMITTED"),
  );
}

export function sessionJudgingIsComplete(params: {
  activeFinalistIds: string[];
  judgeAssignmentStatuses: string[];
  judgeScores: FinalSessionJudgeScoreInput[];
  /** @deprecated use assignedJudgeCount — kept for call-site compatibility */
  requiredJudgeCount: number;
  assignedJudgeCount?: number;
}): boolean {
  if (params.activeFinalistIds.length === 0) return false;
  const assignedCount = params.assignedJudgeCount ?? params.judgeAssignmentStatuses.length;
  if (assignedCount === 0) return false;
  if (params.judgeAssignmentStatuses.length !== assignedCount) return false;
  if (!params.judgeAssignmentStatuses.every((status) => status === "SUBMITTED")) {
    return false;
  }
  for (const finalistId of params.activeFinalistIds) {
    const submittedForFinalist = params.judgeScores.filter(
      (score) => score.finalistId === finalistId && score.status === "SUBMITTED",
    );
    if (submittedForFinalist.length < assignedCount) {
      return false;
    }
  }
  return true;
}

export function assertAssignedJudgesScoredCompletely(params: {
  activeFinalistIds: string[];
  requiredCriterionIds: string[];
  judgeAssignments: Array<{
    judgeId: string;
    status: string;
    scores: Array<{
      competitorId: string;
      status: string;
      items: Array<{ criterionId: string }>;
    }>;
  }>;
}): void {
  if (params.judgeAssignments.length === 0) {
    throw new Error("Chưa gán giám khảo cho session.");
  }
  for (const assignment of params.judgeAssignments) {
    if (assignment.status !== "SUBMITTED") {
      throw new Error("Mọi BGK được gán phải SUBMITTED trước khi chốt kết quả.");
    }
    for (const finalistId of params.activeFinalistIds) {
      const score = assignment.scores.find((row) => row.competitorId === finalistId);
      if (!score || score.status !== "SUBMITTED") {
        throw new Error("Thiếu phiếu SUBMITTED của một BGK cho đội ACTIVE.");
      }
      if (!judgeDraftCoversAllCriteria(score, params.requiredCriterionIds)) {
        throw new Error("Phiếu chấm chưa đủ tiêu chí rubric cho một đội ACTIVE.");
      }
    }
  }
}

export function championFinalistId(rankings: FinalSessionRankingRow[]): string | null {
  const champion = rankings.find((row) => row.qualified && row.rank === 1);
  return champion?.finalistId ?? rankings[0]?.finalistId ?? null;
}

export function decimalStringEqual(a: string, b: string): boolean {
  return toDecimal(a).eq(toDecimal(b));
}

export function judgeDraftCoversAllCriteria(
  score: { items: Array<{ criterionId: string }> } | undefined,
  requiredCriterionIds: string[],
): boolean {
  if (!score || requiredCriterionIds.length === 0) return false;
  const present = new Set(score.items.map((item) => item.criterionId));
  return requiredCriterionIds.every((id) => present.has(id));
}

export function countCompleteJudgeDrafts(params: {
  requiredFinalistIds: string[];
  requiredCriterionIds: string[];
  scores: Array<{ competitorId: string; items: Array<{ criterionId: string }> }>;
}): number {
  let complete = 0;
  for (const finalistId of params.requiredFinalistIds) {
    const draft = params.scores.find((score) => score.competitorId === finalistId);
    if (judgeDraftCoversAllCriteria(draft, params.requiredCriterionIds)) {
      complete += 1;
    }
  }
  return complete;
}
