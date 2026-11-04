import { prisma } from "@/lib/db/prisma";
import {
  neutralAttachmentFilename,
  toAuditionSubmissionCode,
} from "@/server/domain/audition-submission-code";
import { resolveSubmissionAssetViews } from "@/lib/submission-assets";
import { buildSubmissionContentView } from "@/lib/submission-content";
import { resolveAuditionContentSnapshot } from "@/config/audition-content";
import { parseCompetitionSettings } from "@/config/competition-settings";
import {
  canStartResubmit,
  getActiveDraftReview,
  getLatestSubmittedReview,
  resolveReviewSubmissionLimit,
} from "@/server/domain/review-scoring";
import { auditionScoringClosedMessage } from "@/server/domain/audition-eligibility";
import { notFound } from "next/navigation";
import {
  getActiveAuditionScoreCalibrationRun,
  listReviewerAssignmentGapFlags,
  loadReviewerCalibrationContext,
} from "@/server/services/audition-score-calibration-service";

export function toReviewerBlindListItem(input: {
  id: string;
  submissionId: string;
  status: string;
  submittedAttemptCount: number;
  reviewSubmissionLimit: number | null;
  reviews: Array<{ status: "DRAFT" | "SUBMITTED"; attemptNumber: number }>;
  gapNeedsReview?: boolean;
  calibrationActive?: boolean;
}) {
  return {
    id: input.id,
    anonymousCode: toAuditionSubmissionCode(input.submissionId),
    status: input.status,
    submittedAttemptCount: input.submittedAttemptCount,
    reviews: input.reviews,
    reviewSubmissionLimit: input.reviewSubmissionLimit,
    gapNeedsReview: input.gapNeedsReview ?? false,
    calibrationActive: input.calibrationActive ?? false,
  };
}

export async function listReviewerAssignmentsForUser(reviewerId: string) {
  const assignments = await prisma.reviewAssignment.findMany({
    where: { reviewerId },
    include: {
      submission: { select: { id: true, reviewSubmissionLimit: true, competitionId: true } },
      reviews: { select: { status: true, attemptNumber: true } },
    },
    orderBy: { updatedAt: "desc" },
  });

  const competitionId = assignments[0]?.submission.competitionId;
  const gapFlags =
    competitionId && assignments.length > 0
      ? await listReviewerAssignmentGapFlags(
          competitionId,
          assignments.map((a) => a.submission.id),
        )
      : new Map<string, boolean>();
  const activeRun = competitionId ? await getActiveAuditionScoreCalibrationRun(competitionId) : null;

  return assignments.map((item) =>
    toReviewerBlindListItem({
      id: item.id,
      submissionId: item.submission.id,
      status: item.status,
      submittedAttemptCount: item.submittedAttemptCount,
      reviewSubmissionLimit: item.submission.reviewSubmissionLimit,
      reviews: item.reviews,
      gapNeedsReview: gapFlags.get(item.submission.id) ?? false,
      calibrationActive: Boolean(activeRun),
    }),
  );
}

export async function loadReviewerAssignmentDetail(params: { assignmentId: string; reviewerId: string }) {
  const assignment = await prisma.reviewAssignment.findUnique({
    where: { id: params.assignmentId },
    include: {
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      submissionVersion: true,
      submission: { select: { id: true, reviewSubmissionLimit: true } },
      competition: true,
      reviews: {
        include: { items: true },
        orderBy: { attemptNumber: "asc" },
      },
    },
  });
  if (!assignment) notFound();
  if (assignment.reviewerId !== params.reviewerId) notFound();

  const settings = parseCompetitionSettings(assignment.competition.settings);
  const anonymousCode = toAuditionSubmissionCode(assignment.submission.id);
  const submissionLimit = resolveReviewSubmissionLimit(
    assignment.submission.reviewSubmissionLimit,
    settings.reviewSubmissionLimit,
  );
  const activeDraft = getActiveDraftReview(assignment.reviews);
  const latestSubmitted = getLatestSubmittedReview(assignment.reviews);
  const scoringClosed = Boolean(auditionScoringClosedMessage(settings.reviewEnabled));
  const mode =
    scoringClosed ||
    (assignment.status === "LOCKED" && !activeDraft) ||
    (assignment.status === "SUBMITTED" && !activeDraft)
      ? "readonly"
      : "edit";
  const canResubmit =
    !scoringClosed && mode === "readonly" && canStartResubmit(assignment.submittedAttemptCount, submissionLimit);

  const auditionSnapshot = resolveAuditionContentSnapshot(
    settings.auditionContent,
    assignment.submissionVersion.auditionContentRevision,
  );
  const content = buildSubmissionContentView(
    assignment.submissionVersion,
    auditionSnapshot.form,
  );
  const assets = await resolveSubmissionAssetViews(content.assetRefs, {
    downloadFilename: (index, originalFilename) =>
      neutralAttachmentFilename(anonymousCode, index, originalFilename),
  });

  const displayTitle =
    settings.blindReviewEnabled
      ? content.title?.trim() || anonymousCode
      : content.title?.trim() || anonymousCode;

  const run = await loadReviewerCalibrationContext({
    competitionId: assignment.competitionId,
    submissionId: assignment.submission.id,
    assignmentId: assignment.id,
    reviewerId: params.reviewerId,
    reviews: assignment.reviews,
    runStartedAt: null,
  });

  return {
    assignmentId: assignment.id,
    anonymousCode,
    displayTitle,
    mode: mode as "readonly" | "edit",
    canResubmit,
    scoringClosed,
    requireComment: settings.requireReviewComment,
    submittedAttemptCount: assignment.submittedAttemptCount,
    submissionLimit,
    activeDraft,
    latestSubmitted,
    calibration: run,
    criteria: assignment.rubric.criteria.map((c) => ({
      id: c.id,
      titleVi: c.titleVi,
      weight: c.weight.toString(),
      minScore: c.minScore.toString(),
      maxScore: c.maxScore.toString(),
      scoreStep: c.scoreStep.toString(),
    })),
    challenge: auditionSnapshot.challenge,
    content: {
      fields: content.fields,
      links: content.links,
      flags: content.flags,
      assets,
    },
  };
}
