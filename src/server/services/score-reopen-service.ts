import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { normalizeAuditReason } from "@/config/field-limits";
import {
  assertAuditionReviewAdminReopenState,
  assertJudgeScoreAdminReopenState,
} from "@/server/domain/score-reopen-policy";
import {
  serializeJudgeScoreForAudit,
  serializeReviewAttemptForAudit,
} from "@/server/domain/score-reopen-snapshots";
import {
  getActiveDraftReview,
  getLatestSubmittedReview,
} from "@/server/domain/review-scoring";
import { Prisma } from "@prisma/client";

async function lockReviewAssignment(tx: Prisma.TransactionClient, assignmentId: string) {
  await tx.$executeRaw`SELECT id FROM "ReviewAssignment" WHERE id = ${assignmentId} FOR UPDATE`;
}

async function auditionResultsPublished(competitionId: string): Promise<boolean> {
  const published = await prisma.selectionSnapshot.count({
    where: { competitionId, publishedAt: { not: null } },
  });
  return published > 0;
}

async function copyLatestSubmittedToNewDraft(
  tx: Prisma.TransactionClient,
  assignmentId: string,
  reviews: Array<{
    attemptNumber: number;
    status: "DRAFT" | "SUBMITTED";
    overallComment: string;
    totalNormalized: Prisma.Decimal;
    items: Array<{
      criterionId: string;
      rawScore: Prisma.Decimal;
      normalizedScore: Prisma.Decimal;
      comment: string;
    }>;
  }>,
) {
  const latestSubmitted = getLatestSubmittedReview(reviews);
  if (!latestSubmitted) {
    throw new Error("Chưa có phiếu đã nộp để mở lại.");
  }
  const nextAttemptNumber =
    reviews.reduce((max, review) => Math.max(max, review.attemptNumber), 0) + 1;
  const created = await tx.review.create({
    data: {
      assignmentId,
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
}

export async function adminReopenAuditionReviewAssignmentInTx(
  tx: Prisma.TransactionClient,
  params: {
    assignmentId: string;
    reason: string;
    reopenedAt: Date;
  },
) {
  await lockReviewAssignment(tx, params.assignmentId);
  const assignment = await tx.reviewAssignment.findUniqueOrThrow({
    where: { id: params.assignmentId },
    include: {
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
    },
  });
  const fresh = assignment.reviews;
  if (getActiveDraftReview(fresh)) {
    throw new Error("Reviewer đang có bản nháp — không mở lại.");
  }
  await copyLatestSubmittedToNewDraft(tx, assignment.id, fresh);
  await tx.reviewAssignment.update({
    where: { id: assignment.id },
    data: {
      status: "DRAFT",
      reopenedAt: params.reopenedAt,
      reopenReason: params.reason,
    },
  });
}

export async function adminReopenAuditionReviewAssignment(params: {
  actorUserId: string;
  assignmentId: string;
  reason: string;
  skipAudit?: boolean;
}) {
  const reason = normalizeAuditReason(params.reason);
  const assignment = await prisma.reviewAssignment.findUniqueOrThrow({
    where: { id: params.assignmentId },
    include: {
      reviewer: { select: { id: true, email: true, name: true } },
      submission: { select: { id: true } },
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
    },
  });

  const latestSubmitted = getLatestSubmittedReview(assignment.reviews);
  assertAuditionReviewAdminReopenState({
    assignmentStatus: assignment.status,
    hasActiveDraft: Boolean(getActiveDraftReview(assignment.reviews)),
    hasSubmittedAttempt: Boolean(latestSubmitted),
    auditionResultsPublished: await auditionResultsPublished(assignment.competitionId),
  });

  const before = serializeReviewAttemptForAudit(latestSubmitted);
  const reopenedAt = new Date();

  await prisma.$transaction(async (tx) => {
    await adminReopenAuditionReviewAssignmentInTx(tx, {
      assignmentId: assignment.id,
      reason,
      reopenedAt,
    });
  });

  if (!params.skipAudit) {
    await writeAuditLog({
      actorUserId: params.actorUserId,
      competitionId: assignment.competitionId,
      action: "review.admin_reopen",
      entityType: "ReviewAssignment",
      entityId: assignment.id,
      reason,
      before,
      after: {
        reopenedAt: reopenedAt.toISOString(),
        reviewerId: assignment.reviewerId,
        reviewerEmail: assignment.reviewer.email,
        submissionId: assignment.submissionId,
      },
    });
  }

  return { ok: true as const, before, reopenedAt };
}

export async function adminReopenJudgeScore(params: {
  actorUserId: string;
  judgeScoreId: string;
  reason: string;
}) {
  const reason = normalizeAuditReason(params.reason);
  const score = await prisma.judgeScore.findUniqueOrThrow({
    where: { id: params.judgeScoreId },
    include: {
      items: true,
      competitor: { select: { displayName: true } },
      assignment: {
        include: {
          judge: { select: { id: true, email: true, name: true } },
          match: { select: { id: true, code: true, status: true, resultStatus: true, competitionId: true } },
        },
      },
    },
  });

  assertJudgeScoreAdminReopenState({
    judgeScoreStatus: score.status,
    matchStatus: score.assignment.match.status,
    sessionResultStatus: score.assignment.match.resultStatus,
  });

  const before = serializeJudgeScoreForAudit(score);
  const reopenedAt = new Date();

  await prisma.$transaction(async (tx) => {
    const locked = await tx.judgeScore.findUniqueOrThrow({
      where: { id: score.id },
      include: { assignment: true },
    });
    if (locked.status !== "SUBMITTED") {
      throw new Error("Chỉ mở lại phiếu đã nộp.");
    }
    await tx.judgeScore.update({
      where: { id: score.id },
      data: {
        status: "DRAFT",
        submittedAt: null,
        reopenedAt,
        reopenReason: reason,
      },
    });
    if (locked.assignment.status === "SUBMITTED") {
      await tx.judgeAssignment.update({
        where: { id: locked.assignmentId },
        data: { status: "REOPENED" },
      });
    }
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: score.assignment.match.competitionId,
    action: "judge.admin_reopen",
    entityType: "JudgeScore",
    entityId: score.id,
    reason,
    before,
    after: {
      reopenedAt: reopenedAt.toISOString(),
      matchId: score.assignment.match.id,
      matchCode: score.assignment.match.code,
      judgeId: score.assignment.judgeId,
      judgeEmail: score.assignment.judge.email,
      competitorId: score.competitorId,
      competitorName: score.competitor.displayName,
    },
  });

  return { ok: true as const };
}

export async function logReviewAdminResubmitAudit(params: {
  actorUserId: string;
  competitionId: string;
  assignmentId: string;
  beforeAttempt: ReturnType<typeof serializeReviewAttemptForAudit>;
  afterAttempt: ReturnType<typeof serializeReviewAttemptForAudit>;
}) {
  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: params.competitionId,
    action: "review.admin_resubmit",
    entityType: "ReviewAssignment",
    entityId: params.assignmentId,
    before: params.beforeAttempt ?? undefined,
    after: params.afterAttempt ?? undefined,
  });
}

export async function logJudgeAdminResubmitAudit(params: {
  actorUserId: string;
  competitionId: string;
  judgeScoreId: string;
  before: ReturnType<typeof serializeJudgeScoreForAudit>;
  after: ReturnType<typeof serializeJudgeScoreForAudit>;
}) {
  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: params.competitionId,
    action: "judge.admin_resubmit",
    entityType: "JudgeScore",
    entityId: params.judgeScoreId,
    before: params.before,
    after: params.after,
  });
}
