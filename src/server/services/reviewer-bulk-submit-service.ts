import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { parseCompetitionSettings } from "@/config/competition-settings";
import { toAuditionSubmissionCode } from "@/server/domain/audition-submission-code";
import {
  classifyReviewAssignmentForBulkSubmit,
  type BulkSubmitBucket,
} from "@/server/domain/bulk-review-submit";
import {
  resolveReviewSubmissionLimit,
  ReviewValidationError,
} from "@/server/domain/review-scoring";
import { submitReview } from "@/server/services/review-service";

export type BulkSubmitPreviewItem = {
  assignmentId: string;
  submissionCode: string;
  bucket: BulkSubmitBucket;
  reasons: string[];
  expectedTotal: string | null;
};

export type BulkSubmitPreview = {
  eligible: BulkSubmitPreviewItem[];
  invalid: BulkSubmitPreviewItem[];
  alreadySubmitted: BulkSubmitPreviewItem[];
  locked: BulkSubmitPreviewItem[];
};

export type BulkSubmitResultItem = {
  assignmentId: string;
  submissionCode: string;
  ok: boolean;
  message: string;
};

const bulkSubmitInflight = new Map<string, Promise<BulkSubmitResultItem[]>>();

function mapCriterionRules(
  criteria: Array<{
    id: string;
    titleVi: string;
    minScore: { toString(): string };
    maxScore: { toString(): string };
    scoreStep: { toString(): string };
    weight: { toString(): string };
  }>,
) {
  return criteria.map((criterion) => ({
    id: criterion.id,
    titleVi: criterion.titleVi,
    minScore: criterion.minScore.toString(),
    maxScore: criterion.maxScore.toString(),
    scoreStep: criterion.scoreStep.toString(),
    weight: criterion.weight.toString(),
  }));
}

async function loadReviewerAssignments(reviewerId: string) {
  return prisma.reviewAssignment.findMany({
    where: { reviewerId, status: { not: "DECLINED" } },
    include: {
      competition: true,
      submission: { select: { id: true, reviewSubmissionLimit: true } },
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
    },
    orderBy: { updatedAt: "desc" },
  });
}

function classifyAssignments(
  assignments: Awaited<ReturnType<typeof loadReviewerAssignments>>,
): BulkSubmitPreview {
  const preview: BulkSubmitPreview = {
    eligible: [],
    invalid: [],
    alreadySubmitted: [],
    locked: [],
  };

  for (const assignment of assignments) {
    const settings = parseCompetitionSettings(assignment.competition.settings);
    const submissionLimit = resolveReviewSubmissionLimit(
      assignment.submission.reviewSubmissionLimit,
      settings.reviewSubmissionLimit,
    );
    const classification = classifyReviewAssignmentForBulkSubmit({
      reviewEnabled: settings.reviewEnabled,
      assignmentStatus: assignment.status,
      submittedAttemptCount: assignment.submittedAttemptCount,
      submissionLimit,
      reopenedAt: assignment.reopenedAt,
      reviews: assignment.reviews,
      criteria: mapCriterionRules(assignment.rubric.criteria),
      requireReviewComment: settings.requireReviewComment,
    });
    const item: BulkSubmitPreviewItem = {
      assignmentId: assignment.id,
      submissionCode: toAuditionSubmissionCode(assignment.submission.id),
      bucket: classification.bucket,
      reasons: classification.reasons,
      expectedTotal: classification.expectedTotal,
    };
    if (classification.bucket === "eligible") preview.eligible.push(item);
    else if (classification.bucket === "invalid") preview.invalid.push(item);
    else if (classification.bucket === "already_submitted") preview.alreadySubmitted.push(item);
    else preview.locked.push(item);
  }

  return preview;
}

export async function previewBulkReviewSubmit(reviewerId: string): Promise<BulkSubmitPreview> {
  const assignments = await loadReviewerAssignments(reviewerId);
  return classifyAssignments(assignments);
}

export async function executeBulkReviewSubmit(params: {
  reviewerId: string;
  confirmAssignmentIds: string[];
}): Promise<BulkSubmitResultItem[]> {
  const inflightKey = params.reviewerId;
  const existing = bulkSubmitInflight.get(inflightKey);
  if (existing) return existing;

  const run = (async () => {
    const assignments = await loadReviewerAssignments(params.reviewerId);
    const preview = classifyAssignments(assignments);
    const eligibleIds = new Set(preview.eligible.map((item) => item.assignmentId));
    const requested = [...new Set(params.confirmAssignmentIds)];
    const toSubmit = requested.filter((id) => eligibleIds.has(id));

    const results: BulkSubmitResultItem[] = [];
    for (const assignmentId of requested) {
      if (!eligibleIds.has(assignmentId)) {
        const bucketItem =
          preview.invalid.find((i) => i.assignmentId === assignmentId) ??
          preview.alreadySubmitted.find((i) => i.assignmentId === assignmentId) ??
          preview.locked.find((i) => i.assignmentId === assignmentId);
        results.push({
          assignmentId,
          submissionCode: bucketItem?.submissionCode ?? assignmentId,
          ok: false,
          message: bucketItem?.reasons[0] ?? "Phiếu không còn đủ điều kiện nộp.",
        });
        continue;
      }
      try {
        await submitReview({ reviewerId: params.reviewerId, assignmentId });
        results.push({
          assignmentId,
          submissionCode: toAuditionSubmissionCode(
            assignments.find((a) => a.id === assignmentId)!.submission.id,
          ),
          ok: true,
          message: "Đã nộp.",
        });
      } catch (error) {
        const message =
          error instanceof ReviewValidationError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Không thể nộp.";
        results.push({
          assignmentId,
          submissionCode: toAuditionSubmissionCode(
            assignments.find((a) => a.id === assignmentId)!.submission.id,
          ),
          ok: false,
          message,
        });
      }
    }

    const competitionId = assignments[0]?.competitionId;
    if (competitionId && toSubmit.length > 0) {
      await writeAuditLog({
        actorUserId: params.reviewerId,
        competitionId,
        action: "review.bulk_submit",
        entityType: "User",
        entityId: params.reviewerId,
        after: {
          requested: requested.length,
          submitted: results.filter((r) => r.ok).length,
          failed: results.filter((r) => !r.ok).length,
        },
      });
    }

    return results;
  })();

  bulkSubmitInflight.set(inflightKey, run);
  try {
    return await run;
  } finally {
    bulkSubmitInflight.delete(inflightKey);
  }
}
