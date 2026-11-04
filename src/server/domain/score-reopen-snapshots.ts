type ReviewItemLike = {
  criterionId: string;
  rawScore: { toString(): string };
  comment: string;
};

type ReviewAttemptLike = {
  attemptNumber: number;
  status: string;
  overallComment: string;
  totalNormalized: { toString(): string };
  submittedAt: Date | null;
  items: ReviewItemLike[];
};

export function serializeReviewAttemptForAudit(attempt: ReviewAttemptLike | null | undefined) {
  if (!attempt) return null;
  return {
    attemptNumber: attempt.attemptNumber,
    status: attempt.status,
    overallComment: attempt.overallComment,
    totalNormalized: attempt.totalNormalized.toString(),
    submittedAt: attempt.submittedAt?.toISOString() ?? null,
    items: attempt.items.map((item) => ({
      criterionId: item.criterionId,
      rawScore: item.rawScore.toString(),
      comment: item.comment,
    })),
  };
}

type JudgeScoreLike = {
  id: string;
  competitorId: string;
  status: string;
  overallComment: string;
  totalNormalized: { toString(): string };
  submittedAt: Date | null;
  items: ReviewItemLike[];
};

export function serializeJudgeScoreForAudit(score: JudgeScoreLike) {
  return {
    judgeScoreId: score.id,
    competitorId: score.competitorId,
    status: score.status,
    overallComment: score.overallComment,
    totalNormalized: score.totalNormalized.toString(),
    submittedAt: score.submittedAt?.toISOString() ?? null,
    items: score.items.map((item) => ({
      criterionId: item.criterionId,
      rawScore: item.rawScore.toString(),
      comment: item.comment,
    })),
  };
}
