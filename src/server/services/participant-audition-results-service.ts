import { prisma } from "@/lib/db/prisma";
import { AUDITION_REVIEW_PIPELINE } from "@/server/domain/audition-eligibility";
import { coerceReviewOverallComment } from "@/server/domain/reviewer-comment";
import {
  detectParticipantFeedbackPublicationRisks,
  isAuditionResultsPublished,
} from "@/server/domain/audition-results-publication";
import { formatAuditionScorePair } from "@/server/domain/scoring";
import { getLatestSubmittedReview } from "@/server/domain/review-scoring";
import { loadActiveNormalizedScoreMap } from "@/server/services/audition-admin-normalized-repository";
import { getMyRegistration } from "@/server/services/registration-service";
import { SubmissionStatus } from "@prisma/client";
import { PROFILE_VALUE_MISSING_LABEL } from "@/server/domain/participant-profile";

export type ParticipantReviewerFeedback = {
  slot: 1 | 2;
  label: "Reviewer 1" | "Reviewer 2";
  overallComment: string;
  criteriaComments: Array<{ titleVi: string; comment: string }>;
};

export type ParticipantAuditionResultsView = {
  selectedForFinals: boolean;
  officialScoreDisplay: string;
  officialScoreRaw: string | null;
  reviewers: ParticipantReviewerFeedback[];
  finalistsPageEnabled: boolean;
};

export async function loadParticipantAuditionResults(params: {
  userId: string;
  competitionId: string;
  finalistPublicationEnabled: boolean;
}): Promise<ParticipantAuditionResultsView | null> {
  const published = await isAuditionResultsPublished(params.competitionId);
  if (!published) return null;

  const registration = await getMyRegistration(params.userId, params.competitionId);
  if (!registration) return null;

  const finalistsPageEnabled =
    params.finalistPublicationEnabled &&
    (await prisma.finalist.count({
      where: { competitionId: params.competitionId, published: true },
    })) > 0;

  const submission = await prisma.submission.findFirst({
    where: {
      competitionId: params.competitionId,
      registrationId: registration.id,
      deletedAt: null,
      currentVersionId: { not: null },
      status: { in: [...AUDITION_REVIEW_PIPELINE] as SubmissionStatus[] },
    },
    include: {
      reviews: {
        where: { status: { not: "DECLINED" } },
        include: {
          rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
          reviews: {
            include: { items: { include: { criterion: { select: { titleVi: true } } } } },
            orderBy: { attemptNumber: "asc" },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  if (!submission) return null;

  const normalizedMap = await loadActiveNormalizedScoreMap(params.competitionId);
  const officialRaw = normalizedMap.get(submission.id) ?? null;
  const officialScoreDisplay = officialRaw
    ? formatAuditionScorePair(officialRaw)
    : PROFILE_VALUE_MISSING_LABEL;

  const reviewers: ParticipantReviewerFeedback[] = [];
  const slots = submission.reviews.slice(0, 2);
  slots.forEach((assignment, index) => {
      const latest = getLatestSubmittedReview(assignment.reviews);
      if (!latest) return;
      const slot = (index + 1) as 1 | 2;
      const criterionMap = new Map(
        assignment.rubric.criteria.map((c) => [c.id, c.titleVi]),
      );
      const criteriaComments = latest.items
        .map((item) => {
          const comment = item.comment?.trim();
          if (!comment) return null;
          return {
            titleVi: item.criterion?.titleVi ?? criterionMap.get(item.criterionId) ?? "Tiêu chí",
            comment,
          };
        })
        .filter((row): row is { titleVi: string; comment: string } => row !== null);

      reviewers.push({
        slot,
        label: slot === 1 ? "Reviewer 1" : "Reviewer 2",
        overallComment: coerceReviewOverallComment(latest.overallComment),
        criteriaComments,
      });
  });

  return {
    selectedForFinals: registration.status === "SELECTED",
    officialScoreDisplay,
    officialScoreRaw: officialRaw,
    reviewers,
    finalistsPageEnabled,
  };
}

export type AuditionResultsPublishCheckRow = {
  audCode: string;
  teamLabel: string;
  hasOfficialScore: boolean;
  feedbackRiskCount: number;
  riskSamples: string[];
};

export async function loadAuditionResultsPublishCheck(
  competitionId: string,
): Promise<{ published: boolean; rows: AuditionResultsPublishCheckRow[] }> {
  const published = await isAuditionResultsPublished(competitionId);
  if (published) {
    return { published: true, rows: [] };
  }

  const normalizedMap = await loadActiveNormalizedScoreMap(competitionId);
  const submissions = await prisma.submission.findMany({
    where: {
      competitionId,
      deletedAt: null,
      currentVersionId: { not: null },
      status: { in: [...AUDITION_REVIEW_PIPELINE] as SubmissionStatus[] },
      registration: { status: { notIn: ["INELIGIBLE", "WITHDRAWN"] } },
    },
    include: {
      registration: { include: { team: true, owner: { include: { profile: true } } } },
      reviews: {
        where: { status: { not: "DECLINED" } },
        include: {
          reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { id: "asc" },
  });

  const rows: AuditionResultsPublishCheckRow[] = [];
  for (const submission of submissions) {
    const risks = new Set<string>();
    for (const assignment of submission.reviews.slice(0, 2)) {
      const latest = getLatestSubmittedReview(assignment.reviews);
      if (!latest) continue;
      const texts = [
        latest.overallComment,
        ...latest.items.map((i) => i.comment ?? ""),
      ];
      for (const text of texts) {
        for (const risk of detectParticipantFeedbackPublicationRisks(text)) {
          risks.add(risk);
        }
      }
    }
    const code = submission.registration.code;
    rows.push({
      audCode: code,
      teamLabel:
        submission.registration.team?.teamName?.trim() ||
        submission.registration.owner.profile?.fullName ||
        code,
      hasOfficialScore: normalizedMap.has(submission.id),
      feedbackRiskCount: risks.size,
      riskSamples: [...risks].slice(0, 3),
    });
  }
  return { published: false, rows };
}
