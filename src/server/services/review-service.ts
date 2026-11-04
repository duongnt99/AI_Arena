import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { normalizeCriterionScore, rubricWeightsSumTo100 } from "@/server/domain/scoring";
import {
  assertValidReviewDraftItems,
  canStartResubmit,
  computeReviewTotalNormalized,
  getActiveDraftReview,
  getLatestSubmittedReview,
  hasSubmissionAttemptsRemaining,
  resolveReviewSubmissionLimit,
  reviewCommentRejection,
  ReviewValidationError,
} from "@/server/domain/review-scoring";
import { parseCompetitionSettings } from "@/config/competition-settings";
import {
  auditionScoringClosedMessage,
  isAuditionAssignmentEligible,
  assertExactlyTwoDistinctReviewers,
  AUDITION_REVIEW_PIPELINE,
} from "@/server/domain/audition-eligibility";
import { rankAuditionBoard, type AuditionRankRow } from "@/server/domain/audition-ranking";
import {
  hasActiveAuditionAdminNormalizedBatch,
  loadActiveNormalizedScoreMap,
} from "@/server/services/audition-admin-normalized-repository";
import {
  reviewDraftEditsAllowed,
  reviewSubmitBypassesAttemptLimit,
} from "@/server/domain/score-reopen-policy";
import { serializeReviewAttemptForAudit } from "@/server/domain/score-reopen-snapshots";
import {
  logReviewAdminResubmitAudit,
} from "@/server/services/score-reopen-service";
import { SubmissionStatus } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";
import { Prisma } from "@prisma/client";

type SubmissionWithReviewAssignments = {
  id: string;
  competitionId: string;
  currentVersionId: string | null;
  status: string;
  reviews: Array<{
    id: string;
    reviewerId: string;
    status: string;
    submittedAttemptCount: number;
    reviews: Array<{ status: "DRAFT" | "SUBMITTED"; attemptNumber: number }>;
  }>;
};

export function reviewAssignmentHasStartedScoring(assignment: {
  status: string;
  submittedAttemptCount: number;
  reviews: Array<{ status: "DRAFT" | "SUBMITTED"; attemptNumber: number }>;
}): boolean {
  if (assignment.submittedAttemptCount > 0) return true;
  if (assignment.status === "LOCKED" || assignment.status === "SUBMITTED") return true;
  if (getActiveDraftReview(assignment.reviews)) return true;
  return false;
}

export async function syncSubmissionReviewAssignments(
  tx: Prisma.TransactionClient,
  params: {
    actorUserId: string;
    submission: SubmissionWithReviewAssignments;
    reviewerIds: [string, string];
    rubricId: string;
  },
) {
  assertExactlyTwoDistinctReviewers(params.reviewerIds);
  const uniqueReviewerIds = [...new Set(params.reviewerIds)];
  if (!params.submission.currentVersionId) {
    throw new Error("Bài chưa có phiên bản để chấm.");
  }

  const active = params.submission.reviews.filter((item) => item.status !== "DECLINED");
  const locked = active.filter((item) => reviewAssignmentHasStartedScoring(item));
  const mutable = active.filter((item) => !reviewAssignmentHasStartedScoring(item));

  const targetSet = new Set(uniqueReviewerIds);
  for (const assignment of locked) {
    if (!targetSet.has(assignment.reviewerId)) {
      throw new Error("Không thể đổi reviewer đã có nháp hoặc đã nộp phiếu.");
    }
  }

  for (const assignment of mutable) {
    if (!targetSet.has(assignment.reviewerId)) {
      const reviewIds = await tx.review.findMany({
        where: { assignmentId: assignment.id },
        select: { id: true },
      });
      if (reviewIds.length > 0) {
        await tx.reviewScoreItem.deleteMany({ where: { reviewId: { in: reviewIds.map((r) => r.id) } } });
        await tx.review.deleteMany({ where: { assignmentId: assignment.id } });
      }
      await tx.reviewAssignment.delete({ where: { id: assignment.id } });
    }
  }

  const remaining = new Set([
    ...locked.map((item) => item.reviewerId),
    ...mutable.filter((item) => targetSet.has(item.reviewerId)).map((item) => item.reviewerId),
  ]);

  for (const reviewerId of uniqueReviewerIds) {
    if (remaining.has(reviewerId)) continue;
    await tx.reviewAssignment.create({
      data: {
        competitionId: params.submission.competitionId,
        submissionId: params.submission.id,
        submissionVersionId: params.submission.currentVersionId,
        reviewerId,
        rubricId: params.rubricId,
        status: "ASSIGNED",
      },
    });
    remaining.add(reviewerId);
  }

  if (remaining.size !== 2) {
    throw new Error("Sau đồng bộ phải có đúng 2 reviewer đang gán.");
  }

  if (["DRAFT", "SUBMITTED"].includes(params.submission.status)) {
    await tx.submission.update({
      where: { id: params.submission.id },
      data: { status: "UNDER_REVIEW" },
    });
  }
}

type ReviewItemInput = { criterionId: string; rawScore: string; comment?: string };

type ReviewWithItems = {
  id: string;
  attemptNumber: number;
  status: "DRAFT" | "SUBMITTED";
  overallComment: string;
  totalNormalized: Decimal;
  submittedAt: Date | null;
  items: Array<{
    criterionId: string;
    rawScore: Decimal;
    normalizedScore: Decimal;
    comment: string;
  }>;
};

function mapCriterionRules(
  criteria: Array<{
    id: string;
    titleVi: string;
    minScore: Decimal;
    maxScore: Decimal;
    scoreStep: Decimal;
    weight: Decimal;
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

async function getAssignmentForReviewer(assignmentId: string) {
  return prisma.reviewAssignment.findUniqueOrThrow({
    where: { id: assignmentId },
    include: {
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      reviews: {
        include: { items: true },
        orderBy: { attemptNumber: "asc" },
      },
      competition: true,
      submission: { select: { reviewSubmissionLimit: true } },
    },
  });
}

function assertAuditionScoringOpen(settings: unknown) {
  const parsed = parseCompetitionSettings(settings);
  const message = auditionScoringClosedMessage(parsed.reviewEnabled);
  if (message) throw new Error(message);
}

function reviewSubmissionLimitForAssignment(assignment: {
  submission: { reviewSubmissionLimit: number | null };
  competition: { settings: unknown };
}) {
  const settings = parseCompetitionSettings(assignment.competition.settings);
  return resolveReviewSubmissionLimit(assignment.submission.reviewSubmissionLimit, settings.reviewSubmissionLimit);
}

async function lockReviewAssignment(tx: Prisma.TransactionClient, assignmentId: string) {
  await tx.$executeRaw`SELECT id FROM "ReviewAssignment" WHERE id = ${assignmentId} FOR UPDATE`;
}

async function loadAssignmentReviews(
  tx: Prisma.TransactionClient,
  assignmentId: string,
): Promise<ReviewWithItems[]> {
  return tx.review.findMany({
    where: { assignmentId },
    include: { items: true },
    orderBy: { attemptNumber: "asc" },
  });
}

function isUniqueConstraintError(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

async function getOrCreateActiveDraftReview(
  tx: Prisma.TransactionClient,
  assignment: {
    id: string;
    status: string;
    reviews: ReviewWithItems[];
  },
) {
  const existingDraft = getActiveDraftReview(assignment.reviews);
  if (existingDraft) return existingDraft;

  if (assignment.status === "LOCKED") {
    throw new Error("Đánh giá đã bị khóa.");
  }

  const nextAttemptNumber =
    assignment.reviews.reduce((max, review) => Math.max(max, review.attemptNumber), 0) + 1;
  const latestSubmitted = getLatestSubmittedReview(assignment.reviews);

  try {
    const created = await tx.review.create({
      data: {
        assignmentId: assignment.id,
        attemptNumber: nextAttemptNumber,
        status: "DRAFT",
        overallComment: latestSubmitted?.overallComment ?? "",
        totalNormalized: latestSubmitted?.totalNormalized ?? new Decimal(0),
      },
      include: { items: true },
    });

    if (latestSubmitted) {
      await tx.reviewScoreItem.createMany({
        data: latestSubmitted.items.map((item) => ({
          reviewId: created.id,
          criterionId: item.criterionId,
          rawScore: item.rawScore,
          normalizedScore: item.normalizedScore,
          comment: item.comment,
        })),
      });
      const refreshed = await tx.review.findUniqueOrThrow({
        where: { id: created.id },
        include: { items: true },
      });
      return refreshed;
    }

    return created;
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const afterRace = await loadAssignmentReviews(tx, assignment.id);
      const draft = getActiveDraftReview(afterRace);
      if (draft) return draft;
    }
    throw error;
  }
}

export async function getActiveRubric(competitionId: string, stage: "AUDITION" | "FINAL") {
  return prisma.rubric.findFirst({
    where: { competitionId, stage, isActive: true },
    include: { criteria: { orderBy: { displayOrder: "asc" } } },
  });
}

export async function autoAssignReviewers(params: {
  actorUserId: string;
  competitionId: string;
  reviewersPerSubmission: number;
}) {
  const rubric = await getActiveRubric(params.competitionId, "AUDITION");
  if (!rubric) throw new Error("Chưa có rubric Audition đang kích hoạt.");
  const submissions = await prisma.submission.findMany({
    where: {
      competitionId: params.competitionId,
      deletedAt: null,
      currentVersionId: { not: null },
      status: { in: [...AUDITION_REVIEW_PIPELINE] as SubmissionStatus[] },
      registration: { status: { notIn: ["INELIGIBLE", "WITHDRAWN"] } },
    },
    include: { currentVersion: true, reviews: true, registration: { select: { status: true } } },
  });
  const reviewers = await prisma.roleAssignment.findMany({
    where: { role: "REVIEWER", revokedAt: null },
    include: { user: true },
  });
  const loads = new Map(reviewers.map((item) => [item.userId, 0]));
  for (const submission of submissions) {
    if (
      !isAuditionAssignmentEligible({
        status: submission.status,
        deletedAt: submission.deletedAt,
        currentVersionId: submission.currentVersionId,
        registrationStatus: submission.registration.status,
      })
    ) {
      continue;
    }
    const versionId = submission.currentVersionId;
    if (!versionId) continue;
    const needed = params.reviewersPerSubmission - submission.reviews.filter((r) => r.status !== "DECLINED").length;
    const ranked = [...loads.entries()].sort((a, b) => a[1] - b[1]);
    let assigned = 0;
    for (const [reviewerId] of ranked) {
      if (assigned >= needed) break;
      if (submission.reviews.some((r) => r.reviewerId === reviewerId)) continue;
      await prisma.reviewAssignment.create({
        data: {
          competitionId: params.competitionId,
          submissionId: submission.id,
          submissionVersionId: versionId,
          reviewerId,
          rubricId: rubric.id,
          status: "ASSIGNED",
        },
      });
      loads.set(reviewerId, (loads.get(reviewerId) ?? 0) + 1);
      assigned += 1;
    }
    await prisma.submission.update({
      where: { id: submission.id },
      data: { status: "UNDER_REVIEW" },
    });
  }
  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: params.competitionId,
    action: "review.auto_assign",
    entityType: "Competition",
    entityId: params.competitionId,
  });
}

export async function saveReviewDraft(params: {
  reviewerId: string;
  assignmentId: string;
  overallComment: string;
  recommendation?: "STRONG_YES" | "YES" | "MAYBE" | "NO";
  items: ReviewItemInput[];
}) {
  const assignment = await getAssignmentForReviewer(params.assignmentId);
  if (assignment.reviewerId !== params.reviewerId) {
    throw new Error("Không có quyền với bài được phân công.");
  }
  assertAuditionScoringOpen(assignment.competition.settings);
  const activeDraftForEdit = getActiveDraftReview(assignment.reviews);
  if (
    !reviewDraftEditsAllowed({
      assignmentStatus: assignment.status,
      hasActiveDraft: Boolean(activeDraftForEdit),
    })
  ) {
    if (assignment.status === "SUBMITTED" && !activeDraftForEdit) {
      throw new Error("Đánh giá đã nộp. Bấm Chấm lại nếu còn lượt nộp.");
    }
    throw new Error("Đánh giá đã bị khóa.");
  }

  const criteria = mapCriterionRules(assignment.rubric.criteria);
  const weights = assignment.rubric.criteria.map((c) => c.weight.toString());
  if (!rubricWeightsSumTo100(weights)) {
    throw new Error("Rubric không hợp lệ: tổng trọng số phải bằng 100%.");
  }
  assertValidReviewDraftItems(params.items, criteria);
  const total = computeReviewTotalNormalized(params.items, criteria);

  const normalizedItems = params.items.map((item) => {
    const criterion = criteria.find((entry) => entry.id === item.criterionId);
    if (!criterion) throw new ReviewValidationError("Tiêu chí không thuộc rubric.", []);
    const normalizedScore = normalizeCriterionScore({
      rawScore: item.rawScore.trim(),
      minScore: criterion.minScore,
      maxScore: criterion.maxScore,
      weight: criterion.weight,
    });
    return {
      criterionId: item.criterionId,
      rawScore: item.rawScore.trim(),
      normalizedScore: normalizedScore.toString(),
      comment: item.comment ?? "",
    };
  });

  const savedAt = new Date();
  await prisma.$transaction(async (tx) => {
    await lockReviewAssignment(tx, assignment.id);
    const freshReviews = await loadAssignmentReviews(tx, assignment.id);
    const draft = await getOrCreateActiveDraftReview(tx, { ...assignment, reviews: freshReviews });
    await tx.review.update({
      where: { id: draft.id, status: "DRAFT" },
      data: {
        overallComment: params.overallComment,
        recommendation: params.recommendation,
        totalNormalized: total,
      },
    });
    await tx.reviewScoreItem.deleteMany({ where: { reviewId: draft.id } });
    await tx.reviewScoreItem.createMany({
      data: normalizedItems.map((item) => ({
        reviewId: draft.id,
        criterionId: item.criterionId,
        rawScore: item.rawScore,
        normalizedScore: item.normalizedScore,
        comment: item.comment,
      })),
    });
    await tx.reviewAssignment.update({
      where: { id: assignment.id },
      data: { status: "DRAFT" },
    });
  });

  return { ok: true as const, savedAt: savedAt.toISOString() };
}

export async function startReviewResubmit(params: { reviewerId: string; assignmentId: string }) {
  const assignment = await getAssignmentForReviewer(params.assignmentId);
  if (assignment.reviewerId !== params.reviewerId) {
    throw new Error("Không có quyền với bài được phân công.");
  }
  assertAuditionScoringOpen(assignment.competition.settings);

  const result = await prisma.$transaction(async (tx) => {
    await lockReviewAssignment(tx, assignment.id);
    const reviews = await loadAssignmentReviews(tx, assignment.id);
    const existingDraft = getActiveDraftReview(reviews);
    if (existingDraft) {
      return { reused: true as const };
    }

    const lockedAssignment = await tx.reviewAssignment.findUniqueOrThrow({
      where: { id: assignment.id },
      include: { competition: true, submission: { select: { reviewSubmissionLimit: true } } },
    });
    if (lockedAssignment.status === "LOCKED") {
      throw new Error("Đánh giá đã bị khóa.");
    }
    const submissionLimit = reviewSubmissionLimitForAssignment(lockedAssignment);
    if (!canStartResubmit(lockedAssignment.submittedAttemptCount, submissionLimit)) {
      throw new Error("Đã dùng hết số lượt nộp đánh giá.");
    }
    const latestSubmitted = getLatestSubmittedReview(reviews);
    if (!latestSubmitted) {
      throw new Error("Chưa có đánh giá đã nộp để chấm lại.");
    }

    const nextAttemptNumber = latestSubmitted.attemptNumber + 1;
    try {
      const created = await tx.review.create({
        data: {
          assignmentId: assignment.id,
          attemptNumber: nextAttemptNumber,
          status: "DRAFT",
          overallComment: latestSubmitted.overallComment,
          totalNormalized: latestSubmitted.totalNormalized,
        },
      });
      await tx.reviewScoreItem.createMany({
        data: latestSubmitted.items.map((item) => ({
          reviewId: created.id,
          criterionId: item.criterionId,
          rawScore: item.rawScore,
          normalizedScore: item.normalizedScore,
          comment: item.comment,
        })),
      });
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        const afterRace = await loadAssignmentReviews(tx, assignment.id);
        if (getActiveDraftReview(afterRace)) {
          return { reused: true as const };
        }
      }
      throw error;
    }

    await tx.reviewAssignment.update({
      where: { id: assignment.id },
      data: { status: "DRAFT" },
    });
    return { reused: false as const };
  });

  if (!result.reused) {
    await writeAuditLog({
      actorUserId: params.reviewerId,
      competitionId: assignment.competitionId,
      action: "review.resubmit_start",
      entityType: "ReviewAssignment",
      entityId: assignment.id,
    });
  }

  return { ok: true as const, reused: result.reused };
}

export async function submitReview(params: {
  reviewerId: string;
  assignmentId: string;
  draft?: {
    overallComment: string;
    recommendation?: "STRONG_YES" | "YES" | "MAYBE" | "NO";
    items: ReviewItemInput[];
  };
}) {
  const openCheck = await getAssignmentForReviewer(params.assignmentId);
  const settings = parseCompetitionSettings(openCheck.competition.settings);
  assertAuditionScoringOpen(settings);
  if (await hasActiveAuditionAdminNormalizedBatch(openCheck.competition.id)) {
    throw new Error("Đã chốt điểm chuẩn BTC — không thể nộp hoặc sửa phiếu chấm.");
  }
  const draftCommentError = params.draft
    ? reviewCommentRejection(settings.requireReviewComment, params.draft.overallComment)
    : null;
  if (draftCommentError) throw new Error(draftCommentError);

  if (params.draft) {
    await saveReviewDraft({
      reviewerId: params.reviewerId,
      assignmentId: params.assignmentId,
      overallComment: params.draft.overallComment,
      recommendation: params.draft.recommendation,
      items: params.draft.items,
    });
  }

  const assignment = await getAssignmentForReviewer(params.assignmentId);
  if (assignment.reviewerId !== params.reviewerId) {
    throw new Error("Không có quyền.");
  }

  const submittedAt = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    await lockReviewAssignment(tx, assignment.id);
    const lockedAssignment = await tx.reviewAssignment.findUniqueOrThrow({
      where: { id: assignment.id },
      include: {
        rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
        reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
        competition: true,
        submission: { select: { reviewSubmissionLimit: true } },
      },
    });
    if (lockedAssignment.reviewerId !== params.reviewerId) {
      throw new Error("Không có quyền.");
    }
    const draft = getActiveDraftReview(lockedAssignment.reviews);
    if (
      lockedAssignment.status === "LOCKED" &&
      !reviewDraftEditsAllowed({
        assignmentStatus: lockedAssignment.status,
        hasActiveDraft: Boolean(draft),
      })
    ) {
      throw new Error("Đánh giá đã bị khóa.");
    }

    const submissionLimit = reviewSubmissionLimitForAssignment(lockedAssignment);
    const adminReopenCycle = reviewSubmitBypassesAttemptLimit({
      reopenedAt: lockedAssignment.reopenedAt,
      hasActiveDraft: Boolean(draft),
    });
    if (
      !adminReopenCycle &&
      !hasSubmissionAttemptsRemaining(lockedAssignment.submittedAttemptCount, submissionLimit)
    ) {
      throw new Error("Đã dùng hết số lượt nộp đánh giá.");
    }

    const priorSubmitted = lockedAssignment.reopenedAt
      ? getLatestSubmittedReview(
          lockedAssignment.reviews.filter((review) => review.id !== draft?.id),
        )
      : null;
    if (!draft || draft.items.length !== lockedAssignment.rubric.criteria.length) {
      throw new Error("Cần chấm đủ các tiêu chí trước khi nộp.");
    }
    const savedCommentError = reviewCommentRejection(
      parseCompetitionSettings(lockedAssignment.competition.settings).requireReviewComment,
      draft.overallComment,
    );
    if (savedCommentError) throw new Error(savedCommentError);

    const criteria = mapCriterionRules(lockedAssignment.rubric.criteria);
    assertValidReviewDraftItems(
      draft.items.map((item) => ({ criterionId: item.criterionId, rawScore: item.rawScore.toString() })),
      criteria,
    );

    const nextSubmittedAttemptCount = lockedAssignment.submittedAttemptCount + 1;
    const assignmentUpdate = await tx.reviewAssignment.updateMany({
      where: {
        id: lockedAssignment.id,
        version: lockedAssignment.version,
        submittedAttemptCount: lockedAssignment.submittedAttemptCount,
        status: lockedAssignment.reopenedAt ? { in: ["DRAFT", "SUBMITTED", "REOPENED"] } : { not: "LOCKED" },
      },
      data: {
        status: "SUBMITTED",
        submittedAt,
        submittedAttemptCount: nextSubmittedAttemptCount,
        reopenedAt: null,
        reopenReason: null,
        version: { increment: 1 },
      },
    });
    if (assignmentUpdate.count === 0) {
      throw new Error("Trạng thái đánh giá đã thay đổi, tải lại trang.");
    }

    const reviewUpdate = await tx.review.updateMany({
      where: { id: draft.id, status: "DRAFT" },
      data: {
        status: "SUBMITTED",
        submittedAt,
        version: { increment: 1 },
      },
    });
    if (reviewUpdate.count === 0) {
      throw new Error("Bản nháp đã thay đổi, tải lại trang.");
    }

    const afterSubmitted = draft
      ? serializeReviewAttemptForAudit({
          ...draft,
          status: "SUBMITTED",
          submittedAt,
        })
      : null;

    return {
      nextSubmittedAttemptCount,
      adminResubmit: Boolean(lockedAssignment.reopenedAt),
      priorSubmitted: priorSubmitted ? serializeReviewAttemptForAudit(priorSubmitted) : null,
      afterSubmitted,
    };
  });

  if (updated.adminResubmit && updated.priorSubmitted && updated.afterSubmitted) {
    await logReviewAdminResubmitAudit({
      actorUserId: params.reviewerId,
      competitionId: assignment.competitionId,
      assignmentId: assignment.id,
      beforeAttempt: updated.priorSubmitted,
      afterAttempt: updated.afterSubmitted,
    });
  }

  await writeAuditLog({
    actorUserId: params.reviewerId,
    competitionId: assignment.competitionId,
    action: updated.nextSubmittedAttemptCount > 1 ? "review.resubmit" : "review.submit",
    entityType: "ReviewAssignment",
    entityId: assignment.id,
    after: { submittedAttemptCount: updated.nextSubmittedAttemptCount },
  });

  return { ok: true as const, submittedAttemptCount: updated.nextSubmittedAttemptCount };
}

export function getCanonicalReviewForAssignment(reviews: ReviewWithItems[]) {
  return getLatestSubmittedReview(reviews) ?? getActiveDraftReview(reviews);
}

function rawScoreForCode(
  review: { items: Array<{ rawScore: { toString(): string }; criterion?: { code: string } }> } | null | undefined,
  code: string,
): string {
  const item = review?.items.find((entry) => entry.criterion?.code === code);
  return item?.rawScore.toString() ?? "0";
}

export async function rankSubmissions(competitionId: string): Promise<AuditionRankRow[]> {
  const competition = await prisma.competition.findUniqueOrThrow({ where: { id: competitionId } });
  const settings = parseCompetitionSettings(competition.settings);
  const normalizedScores = await loadActiveNormalizedScoreMap(competitionId);

  const submissions = await prisma.submission.findMany({
    where: {
      competitionId,
      deletedAt: null,
      currentVersionId: { not: null },
      status: { in: [...AUDITION_REVIEW_PIPELINE] as SubmissionStatus[] },
      registration: { status: { notIn: ["INELIGIBLE", "WITHDRAWN"] } },
    },
    include: {
      registration: { select: { id: true, code: true, status: true } },
      reviews: {
        where: { status: { not: "DECLINED" } },
        include: {
          reviews: {
            include: { items: { include: { criterion: { select: { code: true } } } } },
            orderBy: { attemptNumber: "asc" },
          },
        },
      },
    },
  });

  return rankAuditionBoard(
    submissions
      .filter((submission) =>
        isAuditionAssignmentEligible({
          status: submission.status,
          deletedAt: submission.deletedAt,
          currentVersionId: submission.currentVersionId,
          registrationStatus: submission.registration.status,
        }),
      )
      .map((submission) => {
        const submitted = submission.reviews.filter((item) => item.submittedAttemptCount > 0);
        const canonical = submitted
          .map((item) => getLatestSubmittedReview(item.reviews))
          .filter((review): review is NonNullable<typeof review> => Boolean(review));
        return {
          submissionId: submission.id,
          registrationId: submission.registration.id,
          code: submission.registration.code,
          eligible: true,
          reviewerTotals: canonical.map((review) => review.totalNormalized.toString()),
          feasibilityRaw: canonical.map((review) => rawScoreForCode(review, "FEASIBILITY")),
          creativityRaw: canonical.map((review) => rawScoreForCode(review, "CREATIVITY")),
          adminNormalizedTotal: normalizedScores.get(submission.id) ?? null,
        };
      }),
    settings.finalistCount,
  );
}

export async function assignReviewerManually(params: {
  actorUserId: string;
  submissionId: string;
  reviewerId: string;
}) {
  const submission = await prisma.submission.findUnique({
    where: { id: params.submissionId },
    include: { registration: true, reviews: true },
  });
  if (!submission || submission.deletedAt) throw new Error("Không tìm thấy bài nộp.");
  if (
    !isAuditionAssignmentEligible({
      status: submission.status,
      deletedAt: submission.deletedAt,
      currentVersionId: submission.currentVersionId,
      registrationStatus: submission.registration.status,
    })
  ) {
    throw new Error("Chỉ gán reviewer cho bài đã nộp và còn đủ điều kiện. Bài nháp hoặc đã bị loại không được gán.");
  }
  const reviewer = await prisma.user.findUnique({
    where: { id: params.reviewerId },
    include: { roleAssignments: { where: { role: "REVIEWER", revokedAt: null } } },
  });
  if (!reviewer || reviewer.deletedAt || reviewer.status === "DISABLED" || !reviewer.roleAssignments.length) {
    throw new Error("Tài khoản không phải reviewer đang hiệu lực.");
  }
  const activeAssignments = submission.reviews.filter((item) => item.status !== "DECLINED");
  if (activeAssignments.some((item) => item.reviewerId === reviewer.id)) {
    throw new Error("Reviewer này đã được gán bài của đội đó.");
  }
  const competition = await prisma.competition.findUniqueOrThrow({
    where: { id: submission.competitionId },
  });
  const settings = parseCompetitionSettings(competition.settings);
  if (activeAssignments.length >= settings.numberOfReviewersPerSubmission) {
    throw new Error(
      `Bài đã có ${settings.numberOfReviewersPerSubmission} reviewer. Gỡ reviewer trước khi gán thêm.`,
    );
  }
  const rubric = await getActiveRubric(submission.competitionId, "AUDITION");
  if (!rubric) throw new Error("Chưa có rubric Audition đang kích hoạt.");
  if (!submission.currentVersionId) {
    throw new Error("Chỉ gán reviewer cho bài đã nộp và còn đủ điều kiện. Bài nháp hoặc đã bị loại không được gán.");
  }
  const assignment = await prisma.reviewAssignment.create({
    data: {
      competitionId: submission.competitionId,
      submissionId: submission.id,
      submissionVersionId: submission.currentVersionId,
      reviewerId: reviewer.id,
      rubricId: rubric.id,
      status: "ASSIGNED",
    },
  });
  if (["DRAFT", "SUBMITTED"].includes(submission.status)) {
    await prisma.submission.update({
      where: { id: submission.id },
      data: { status: "UNDER_REVIEW" },
    });
  }
  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: submission.competitionId,
    action: "review.manual_assign",
    entityType: "ReviewAssignment",
    entityId: assignment.id,
    after: { reviewerId: reviewer.id, registrationCode: submission.registration.code },
  });
  return { code: submission.registration.code, reviewerEmail: reviewer.email };
}

export async function unassignReviewer(params: { actorUserId: string; assignmentId: string }) {
  const assignment = await prisma.reviewAssignment.findUnique({
    where: { id: params.assignmentId },
    include: { reviews: true, submission: { include: { registration: true } } },
  });
  if (!assignment) throw new Error("Không tìm thấy phân công.");
  if (
    reviewAssignmentHasStartedScoring({
      status: assignment.status,
      submittedAttemptCount: assignment.submittedAttemptCount,
      reviews: assignment.reviews,
    })
  ) {
    throw new Error("Reviewer đã có nháp hoặc đã nộp phiếu. Không gỡ được — cần SUPER_ADMIN mở lại nếu có sự cố.");
  }
  await prisma.$transaction(async (tx) => {
    const reviewIds = assignment.reviews.map((review) => review.id);
    if (reviewIds.length > 0) {
      await tx.reviewScoreItem.deleteMany({ where: { reviewId: { in: reviewIds } } });
      await tx.review.deleteMany({ where: { id: { in: reviewIds } } });
    }
    await tx.reviewAssignment.delete({ where: { id: assignment.id } });
  });
  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: assignment.competitionId,
    action: "review.unassign",
    entityType: "ReviewAssignment",
    entityId: assignment.id,
    after: { registrationCode: assignment.submission.registration.code },
  });
  return { code: assignment.submission.registration.code };
}
