import Decimal from "decimal.js";
import { aggregateScores, toDecimal } from "@/server/domain/scoring";

export const AUDITION_SCORE_REVIEW_GAP = new Decimal(30);
export const AUDITION_TOP_REVIEW_FROM = 6;
export const AUDITION_TOP_REVIEW_TO = 12;
export const AUDITION_MANUAL_TIE_LABEL = "CẦN BTC/BGK QUYẾT ĐỊNH";
export const AUDITION_SCORE_GAP_LABEL = "Cần rà soát: chênh lệch >= 3.0";
export const AUDITION_TOP_BAND_LABEL = "Top 6–12 cần rà soát";

export type AuditionRankingScoreSource = "REVIEWER_AVERAGE" | "ADMIN_NORMALIZED";

export type AuditionRankSource = {
  submissionId: string;
  registrationId: string;
  code: string;
  eligible: boolean;
  /** Canonical submitted totals, one per reviewer. Ranking requires exactly 2. */
  reviewerTotals: string[];
  feasibilityRaw: string[];
  creativityRaw: string[];
  /** When set, used as primary ranking aggregate instead of reviewer average. */
  adminNormalizedTotal?: string | null;
};

export type AuditionRankRow = {
  submissionId: string;
  registrationId: string;
  code: string;
  eligible: boolean;
  completedReviews: number;
  requiredReviewers: 2;
  aggregate: string | null;
  reviewerAverage: string | null;
  adminNormalizedScore: string | null;
  scoreSource: AuditionRankingScoreSource;
  feasibilityAverage: string | null;
  creativityAverage: string | null;
  scoreGap: string | null;
  needsScoreReview: boolean;
  rank: number | null;
  inTopReviewBand: boolean;
  needsManualTieDecision: boolean;
  incomplete: boolean;
};

type SortKey = {
  aggregate: Decimal;
  feasibility: Decimal;
  creativity: Decimal;
};

function averageOfTwo(values: string[]): Decimal | null {
  if (values.length !== 2) return null;
  return aggregateScores(values);
}

function sortKey(row: AuditionRankSource): SortKey | null {
  const reviewerAverage = averageOfTwo(row.reviewerTotals);
  const aggregate = row.adminNormalizedTotal
    ? toDecimal(row.adminNormalizedTotal)
    : reviewerAverage;
  const feasibility = averageOfTwo(row.feasibilityRaw);
  const creativity = averageOfTwo(row.creativityRaw);
  if (!aggregate || !feasibility || !creativity) return null;
  return { aggregate, feasibility, creativity };
}

function sameKey(a: SortKey, b: SortKey): boolean {
  return a.aggregate.eq(b.aggregate) && a.feasibility.eq(b.feasibility) && a.creativity.eq(b.creativity);
}

function compareKeys(a: SortKey, b: SortKey): number {
  if (!a.aggregate.eq(b.aggregate)) return b.aggregate.comparedTo(a.aggregate);
  if (!a.feasibility.eq(b.feasibility)) return b.feasibility.comparedTo(a.feasibility);
  if (!a.creativity.eq(b.creativity)) return b.creativity.comparedTo(a.creativity);
  return 0;
}

export function rankAuditionBoard(sources: AuditionRankSource[], finalistCount: number): AuditionRankRow[] {
  const ranked: Array<{ source: AuditionRankSource; key: SortKey }> = [];
  const pending: AuditionRankSource[] = [];

  for (const source of sources) {
    if (!source.eligible) continue;
    const key = sortKey(source);
    if (!key) {
      pending.push(source);
      continue;
    }
    ranked.push({ source, key });
  }

  ranked.sort((a, b) => compareKeys(a.key, b.key) || a.source.submissionId.localeCompare(b.source.submissionId));

  const manualTie = new Set<string>();
  const boundary = finalistCount - 1;
  if (boundary >= 0 && ranked.length > boundary + 1 && sameKey(ranked[boundary].key, ranked[boundary + 1].key)) {
    const key = ranked[boundary].key;
    for (const entry of ranked) {
      if (sameKey(entry.key, key)) manualTie.add(entry.source.submissionId);
    }
  }

  const rows: AuditionRankRow[] = ranked.map((entry, index) => {
    const gap = toDecimal(entry.source.reviewerTotals[0]).minus(entry.source.reviewerTotals[1]).abs();
    const rank = index + 1;
    const reviewerAverage = averageOfTwo(entry.source.reviewerTotals);
    const usingNormalized = Boolean(entry.source.adminNormalizedTotal);
    return {
      submissionId: entry.source.submissionId,
      registrationId: entry.source.registrationId,
      code: entry.source.code,
      eligible: true,
      completedReviews: 2,
      requiredReviewers: 2,
      aggregate: entry.key.aggregate.toString(),
      reviewerAverage: reviewerAverage?.toString() ?? null,
      adminNormalizedScore: entry.source.adminNormalizedTotal ?? null,
      scoreSource: usingNormalized ? "ADMIN_NORMALIZED" : "REVIEWER_AVERAGE",
      feasibilityAverage: entry.key.feasibility.toString(),
      creativityAverage: entry.key.creativity.toString(),
      scoreGap: gap.toString(),
      needsScoreReview: gap.gte(AUDITION_SCORE_REVIEW_GAP),
      rank,
      inTopReviewBand: rank >= AUDITION_TOP_REVIEW_FROM && rank <= AUDITION_TOP_REVIEW_TO,
      needsManualTieDecision: manualTie.has(entry.source.submissionId),
      incomplete: false,
    };
  });

  for (const source of pending) {
    const completed = source.reviewerTotals.length;
    rows.push({
      submissionId: source.submissionId,
      registrationId: source.registrationId,
      code: source.code,
      eligible: true,
      completedReviews: completed,
      requiredReviewers: 2,
      aggregate: null,
      reviewerAverage: null,
      adminNormalizedScore: null,
      scoreSource: "REVIEWER_AVERAGE",
      feasibilityAverage: null,
      creativityAverage: null,
      scoreGap: null,
      needsScoreReview: false,
      rank: null,
      inTopReviewBand: false,
      needsManualTieDecision: false,
      incomplete: true,
    });
  }

  return rows;
}
