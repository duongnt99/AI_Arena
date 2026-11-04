import { prisma } from "@/lib/db/prisma";
import { parseCompetitionSettings } from "@/config/competition-settings";
import { toAuditionSubmissionCode } from "@/server/domain/audition-submission-code";
import type { AuditionRankRow } from "@/server/domain/audition-ranking";
import {
  getActiveDraftReview,
  getLatestSubmittedReview,
  resolveReviewSubmissionLimit,
} from "@/server/domain/review-scoring";
import { formatScoreDisplay, formatScoreOutOfTen } from "@/server/domain/scoring";
import { rankSubmissions } from "@/server/services/review-service";
import { reviewStatusLabel } from "@/lib/status-labels";
import {
  buildAuditionRankingTeamSnapshot,
  type AuditionRankingTeamSnapshot,
} from "@/server/domain/audition-ranking-team-snapshot";

export type AuditionReviewerBreakdown = {
  slot: 1 | 2;
  assignmentId: string;
  reviewerLabel: string;
  assignmentStatus: string;
  submittedAttemptCount: number;
  sheetStatus: "none" | "draft" | "submitted";
  totalNormalized: string | null;
  criteria: Array<{ titleVi: string; weight: string; rawScore: string | null }>;
  overallCommentPreview: string | null;
  submittedAt: string | null;
};

export type AuditionRankingAdminRow = AuditionRankRow & {
  submissionHref: string;
  reviewers: AuditionReviewerBreakdown[];
  scoreGapOutOfTen: string | null;
  team: AuditionRankingTeamSnapshot;
};

function reviewerDisplayName(user: { name: string | null; email: string }): string {
  return user.name?.trim() || user.email;
}

function mapCriterionScores(
  review: {
    items: Array<{
      criterionId: string;
      rawScore: { toString(): string };
    }>;
  } | null,
  criteria: Array<{ id: string; titleVi: string; weight: { toString(): string } }>,
) {
  return criteria.map((criterion) => {
    const item = review?.items.find((entry) => entry.criterionId === criterion.id);
    return {
      titleVi: criterion.titleVi,
      weight: criterion.weight.toString(),
      rawScore: item ? item.rawScore.toString() : null,
    };
  });
}

function sheetStatusForAssignment(
  reviews: Array<{ status: "DRAFT" | "SUBMITTED"; attemptNumber: number }>,
  submittedAttemptCount: number,
): "none" | "draft" | "submitted" {
  if (getActiveDraftReview(reviews)) return "draft";
  if (submittedAttemptCount > 0 || getLatestSubmittedReview(reviews)) return "submitted";
  return "none";
}

export async function loadAuditionRankingAdminRows(competitionId: string): Promise<AuditionRankingAdminRow[]> {
  const ranking = await rankSubmissions(competitionId);
  if (ranking.length === 0) return [];

  const submissionIds = ranking.map((row) => row.submissionId);
  const assignments = await prisma.reviewAssignment.findMany({
    where: { competitionId, submissionId: { in: submissionIds }, status: { not: "DECLINED" } },
    include: {
      reviewer: { select: { name: true, email: true } },
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
    },
    orderBy: [{ submissionId: "asc" }, { createdAt: "asc" }],
  });

  const bySubmission = new Map<string, typeof assignments>();
  for (const assignment of assignments) {
    const list = bySubmission.get(assignment.submissionId) ?? [];
    list.push(assignment);
    bySubmission.set(assignment.submissionId, list);
  }

  const submissionRows = await prisma.submission.findMany({
    where: { id: { in: submissionIds }, deletedAt: null },
    select: {
      id: true,
      status: true,
      currentVersion: { select: { submissionTitle: true } },
      registration: {
        include: {
          team: {
            include: {
              members: {
                include: {
                  user: {
                    include: {
                      profile: { include: { institutionRef: true } },
                    },
                  },
                },
                orderBy: { createdAt: "asc" },
              },
            },
          },
          owner: { include: { profile: { include: { institutionRef: true } } } },
        },
      },
    },
  });
  const submissionById = new Map(submissionRows.map((row) => [row.id, row]));

  return ranking.map((row) => {
    const slots = (bySubmission.get(row.submissionId) ?? []).slice(0, 2);
    const reviewers: AuditionReviewerBreakdown[] = slots.map((assignment, index) => {
      const latestSubmitted = getLatestSubmittedReview(assignment.reviews);
      const activeDraft = getActiveDraftReview(assignment.reviews);
      const displayReview = latestSubmitted ?? activeDraft;
      const sheetStatus = sheetStatusForAssignment(assignment.reviews, assignment.submittedAttemptCount);
      const comment = displayReview?.overallComment?.trim() ?? "";
      return {
        slot: (index + 1) as 1 | 2,
        assignmentId: assignment.id,
        reviewerLabel: reviewerDisplayName(assignment.reviewer),
        assignmentStatus: reviewStatusLabel(assignment.status),
        submittedAttemptCount: assignment.submittedAttemptCount,
        sheetStatus,
        totalNormalized: latestSubmitted
          ? formatScoreDisplay(latestSubmitted.totalNormalized.toString())
          : activeDraft
            ? `${formatScoreDisplay(activeDraft.totalNormalized.toString())} (nháp)`
            : null,
        criteria: mapCriterionScores(displayReview, assignment.rubric.criteria),
        overallCommentPreview: comment ? (comment.length > 160 ? `${comment.slice(0, 160)}…` : comment) : null,
        submittedAt: latestSubmitted?.submittedAt?.toISOString() ?? null,
      };
    });

    const submission = submissionById.get(row.submissionId);
    const team = submission
      ? buildAuditionRankingTeamSnapshot(submission.registration, submission)
      : buildAuditionRankingTeamSnapshot(
          {
            id: row.registrationId,
            code: row.code,
            type: "INDIVIDUAL",
            status: "SUBMITTED",
            ownerUserId: "",
            owner: {
              id: "",
              email: "",
              name: null,
              profile: null,
            },
            team: null,
          },
          null,
        );

    return {
      ...row,
      submissionHref: `/admin/submissions/${row.submissionId}`,
      reviewers,
      scoreGapOutOfTen: row.scoreGap ? formatScoreOutOfTen(row.scoreGap) : null,
      team,
    };
  });
}

export type ReviewerMonitoringSummaryRow = {
  reviewerId: string;
  reviewerName: string;
  reviewerEmail: string;
  assigned: number;
  notStarted: number;
  draft: number;
  submitted: number;
  progressPercent: number;
};

export type ReviewerAssignmentMonitoringRow = {
  assignmentId: string;
  submissionId: string;
  audCode: string;
  teamCode: string;
  teamLabel: string;
  criteriaScores: Array<{ titleVi: string; weight: string; rawScore: string | null }>;
  totalNormalized: string | null;
  sheetStatus: "not_started" | "draft" | "submitted";
  assignmentStatus: string;
  submittedAttemptCount: number;
  submissionLimit: number;
  submittedAt: string | null;
  submissionHref: string;
  overallComment: string | null;
  peerReviewers: Array<{
    slot: number;
    reviewerLabel: string;
    totalNormalized: string | null;
    sheetStatus: "not_started" | "draft" | "submitted";
  }>;
};

function assignmentSheetBucket(
  reviews: Array<{ status: "DRAFT" | "SUBMITTED"; attemptNumber: number }>,
  submittedAttemptCount: number,
): "not_started" | "draft" | "submitted" {
  if (getActiveDraftReview(reviews)) return "draft";
  if (submittedAttemptCount > 0) return "submitted";
  return "not_started";
}

export async function listReviewerMonitoringSummaries(
  competitionId: string,
  filters: { q?: string; status?: "all" | "not_started" | "draft" | "submitted" },
): Promise<ReviewerMonitoringSummaryRow[]> {
  const assignments = await prisma.reviewAssignment.findMany({
    where: { competitionId, status: { not: "DECLINED" } },
    include: {
      reviewer: { select: { id: true, name: true, email: true } },
      reviews: { select: { status: true, attemptNumber: true } },
      submission: { select: { reviewSubmissionLimit: true } },
    },
  });

  const byReviewer = new Map<string, typeof assignments>();
  for (const item of assignments) {
    const list = byReviewer.get(item.reviewerId) ?? [];
    list.push(item);
    byReviewer.set(item.reviewerId, list);
  }

  const q = filters.q?.trim().toLowerCase() ?? "";
  const rows: ReviewerMonitoringSummaryRow[] = [];

  for (const [reviewerId, list] of byReviewer) {
    const reviewer = list[0]!.reviewer;
    const name = reviewerDisplayName(reviewer);
    const email = reviewer.email;
    if (q && !name.toLowerCase().includes(q) && !email.toLowerCase().includes(q)) continue;

    let notStarted = 0;
    let draft = 0;
    let submitted = 0;
    for (const item of list) {
      const bucket = assignmentSheetBucket(item.reviews, item.submittedAttemptCount);
      if (bucket === "not_started") notStarted += 1;
      else if (bucket === "draft") draft += 1;
      else submitted += 1;
    }

    if (filters.status === "not_started" && notStarted === 0) continue;
    if (filters.status === "draft" && draft === 0) continue;
    if (filters.status === "submitted" && submitted === 0) continue;

    const assigned = list.length;
    rows.push({
      reviewerId,
      reviewerName: name,
      reviewerEmail: email,
      assigned,
      notStarted,
      draft,
      submitted,
      progressPercent: assigned === 0 ? 0 : Math.round((submitted / assigned) * 100),
    });
  }

  rows.sort((a, b) => a.reviewerName.localeCompare(b.reviewerName, "vi"));
  return rows;
}

export async function listReviewerAssignmentMonitoring(params: {
  competitionId: string;
  reviewerId: string;
  q?: string;
  status?: "all" | "not_started" | "draft" | "submitted";
  page: number;
  pageSize: number;
}): Promise<{ rows: ReviewerAssignmentMonitoringRow[]; total: number }> {
  const competition = await prisma.competition.findUniqueOrThrow({ where: { id: params.competitionId } });
  const defaultLimit = parseCompetitionSettings(competition.settings).reviewSubmissionLimit ?? 1;

  const assignments = await prisma.reviewAssignment.findMany({
    where: { competitionId: params.competitionId, reviewerId: params.reviewerId, status: { not: "DECLINED" } },
    include: {
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
      submission: {
        include: { registration: { include: { team: true, owner: { include: { profile: true } } } } },
      },
    },
    orderBy: { updatedAt: "desc" },
  });

  const submissionIds = [...new Set(assignments.map((a) => a.submissionId))];
  const peers = await prisma.reviewAssignment.findMany({
    where: { competitionId: params.competitionId, submissionId: { in: submissionIds }, status: { not: "DECLINED" } },
    include: {
      reviewer: { select: { name: true, email: true } },
      reviews: { select: { status: true, attemptNumber: true, totalNormalized: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const peersBySubmission = new Map<string, typeof peers>();
  for (const peer of peers) {
    const list = peersBySubmission.get(peer.submissionId) ?? [];
    list.push(peer);
    peersBySubmission.set(peer.submissionId, list);
  }

  const q = params.q?.trim().toLowerCase() ?? "";
  const filtered = assignments.filter((item) => {
    const bucket = assignmentSheetBucket(item.reviews, item.submittedAttemptCount);
    if (params.status && params.status !== "all" && bucket !== params.status) return false;
    const aud = toAuditionSubmissionCode(item.submissionId).toLowerCase();
    const teamCode = item.submission.registration.code.toLowerCase();
    const teamLabel = (item.submission.registration.team?.teamName ?? item.submission.registration.code).toLowerCase();
    if (q && !aud.includes(q) && !teamCode.includes(q) && !teamLabel.includes(q)) return false;
    return true;
  });

  const total = filtered.length;
  const start = (params.page - 1) * params.pageSize;
  const pageItems = filtered.slice(start, start + params.pageSize);

  const rows: ReviewerAssignmentMonitoringRow[] = pageItems.map((item) => {
    const latestSubmitted = getLatestSubmittedReview(item.reviews);
    const activeDraft = getActiveDraftReview(item.reviews);
    const displayReview = latestSubmitted ?? activeDraft;
    const bucket = assignmentSheetBucket(item.reviews, item.submittedAttemptCount);
    const peerList = peersBySubmission.get(item.submissionId) ?? [];
    return {
      assignmentId: item.id,
      submissionId: item.submissionId,
      audCode: toAuditionSubmissionCode(item.submissionId),
      teamCode: item.submission.registration.code,
      teamLabel: item.submission.registration.team?.teamName ?? item.submission.registration.code,
      criteriaScores: mapCriterionScores(displayReview, item.rubric.criteria),
      totalNormalized: latestSubmitted
        ? formatScoreDisplay(latestSubmitted.totalNormalized.toString())
        : activeDraft
          ? `${formatScoreDisplay(activeDraft.totalNormalized.toString())} (nháp)`
          : null,
      sheetStatus: bucket,
      assignmentStatus: reviewStatusLabel(item.status),
      submittedAttemptCount: item.submittedAttemptCount,
      submissionLimit: resolveReviewSubmissionLimit(item.submission.reviewSubmissionLimit, defaultLimit),
      submittedAt: latestSubmitted?.submittedAt?.toISOString() ?? null,
      submissionHref: `/admin/submissions/${item.submissionId}`,
      overallComment: displayReview?.overallComment?.trim() || null,
      peerReviewers: peerList.map((peer, index) => {
        const peerSubmitted = getLatestSubmittedReview(peer.reviews);
        const peerBucket = assignmentSheetBucket(peer.reviews, peer.submittedAttemptCount);
        return {
          slot: index + 1,
          reviewerLabel: reviewerDisplayName(peer.reviewer),
          totalNormalized: peerSubmitted
            ? formatScoreDisplay(peerSubmitted.totalNormalized.toString())
            : null,
          sheetStatus: peerBucket,
        };
      }),
    };
  });

  return { rows, total };
}
