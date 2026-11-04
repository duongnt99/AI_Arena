import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { normalizeAuditReason } from "@/config/field-limits";
import { AUDITION_REVIEW_PIPELINE } from "@/server/domain/audition-eligibility";
import {
  AUDITION_CALIBRATION_BULK_OPEN_TX_MAX_WAIT_MS,
  AUDITION_CALIBRATION_BULK_OPEN_TX_TIMEOUT_MS,
  assessAuditionCalibrationCloseEligibility,
  AUDITION_CALIBRATION_BULK_OPEN_CONFIRM,
  AUDITION_CALIBRATION_CLOSE_CONFIRM,
  AUDITION_CALIBRATION_SNAPSHOT_CREATE_CHUNK,
  calibrationStatusLabel,
  gapOutOfTenFromTotals,
  needsScoreGapReviewFromTotals,
  type CalibrationAttemptSnapshotPayload,
  type CalibrationCriterionSnapshot,
} from "@/server/domain/audition-score-calibration";
import { auditionReviewAdminReopenEligibility } from "@/server/domain/score-reopen-policy";
import { serializeReviewAttemptForAudit } from "@/server/domain/score-reopen-snapshots";
import {
  getActiveDraftReview,
  getLatestSubmittedReview,
} from "@/server/domain/review-scoring";
import { formatScoreDisplay, formatScoreOutOfTen } from "@/server/domain/scoring";
import { assessAuditionOfficialExportGate } from "@/server/services/audition-official-export-service";
import { rankSubmissions } from "@/server/services/review-service";
import { adminReopenAuditionReviewAssignmentInTx } from "@/server/services/score-reopen-service";
import { Prisma, SubmissionStatus } from "@prisma/client";

export const auditionCalibrationBulkOpenTransactionOptions = {
  timeout: AUDITION_CALIBRATION_BULK_OPEN_TX_TIMEOUT_MS,
  maxWait: AUDITION_CALIBRATION_BULK_OPEN_TX_MAX_WAIT_MS,
} satisfies { timeout: number; maxWait: number };

const CALIBRATION_COMPETITION_LOCK_NS = "audition_score_calibration_bulk";

async function auditionResultsPublished(competitionId: string): Promise<boolean> {
  const published = await prisma.selectionSnapshot.count({
    where: { competitionId, publishedAt: { not: null } },
  });
  return published > 0;
}

type AssignmentRow = {
  id: string;
  submissionId: string;
  reviewerId: string;
  status: string;
  submittedAttemptCount: number;
  reviewer: { email: string; name: string | null };
  rubric: { criteria: Array<{ id: string; code: string; titleVi: string; weight: { toString(): string }; maxScore: { toString(): string } }> };
  reviews: Array<{
    attemptNumber: number;
    status: "DRAFT" | "SUBMITTED";
    overallComment: string;
    totalNormalized: { toString(): string };
    submittedAt: Date | null;
    items: Array<{ criterionId: string; rawScore: { toString(): string }; comment: string }>;
  }>;
};

export function buildCalibrationSnapshotPayload(assignment: AssignmentRow): CalibrationAttemptSnapshotPayload | null {
  const latestSubmitted = getLatestSubmittedReview(assignment.reviews);
  if (!latestSubmitted) return null;
  const criteria = assignment.rubric.criteria.map((criterion) => {
    const item = latestSubmitted.items.find((entry) => entry.criterionId === criterion.id);
    return {
      criterionId: criterion.id,
      code: criterion.code,
      titleVi: criterion.titleVi,
      weight: criterion.weight.toString(),
      maxScore: criterion.maxScore.toString(),
      rawScore: item?.rawScore.toString() ?? "0",
    };
  });
  const total = latestSubmitted.totalNormalized.toString();
  return {
    reviewAssignmentId: assignment.id,
    submissionId: assignment.submissionId,
    reviewerId: assignment.reviewerId,
    reviewerEmail: assignment.reviewer.email,
    reviewerName: assignment.reviewer.name?.trim() || assignment.reviewer.email,
    attemptNumber: latestSubmitted.attemptNumber,
    totalNormalized: total,
    totalOutOfTen: formatScoreOutOfTen(total),
    overallComment: latestSubmitted.overallComment,
    criteria,
  };
}

export type CalibrationSnapshotCreateInput = {
  runId: string;
  reviewAssignmentId: string;
  submissionId: string;
  reviewerId: string;
  attemptNumber: number;
  payload: CalibrationAttemptSnapshotPayload;
};

export function planCalibrationBulkOpenWork(
  assignments: AssignmentRow[],
  resultsPublished: boolean,
): {
  snapshotRows: CalibrationSnapshotCreateInput[];
  toReopen: AssignmentRow[];
  failed: Array<{ assignmentId: string; message: string }>;
} {
  const snapshotRows: CalibrationSnapshotCreateInput[] = [];
  const toReopen: AssignmentRow[] = [];
  const failed: Array<{ assignmentId: string; message: string }> = [];

  for (const assignment of assignments) {
    const payload = buildCalibrationSnapshotPayload(assignment);
    if (!payload) continue;

    snapshotRows.push({
      runId: "",
      reviewAssignmentId: assignment.id,
      submissionId: assignment.submissionId,
      reviewerId: assignment.reviewerId,
      attemptNumber: payload.attemptNumber,
      payload,
    });

    const eligibility = auditionReviewAdminReopenEligibility({
      hasPermission: true,
      assignmentStatus: assignment.status,
      hasActiveDraft: Boolean(getActiveDraftReview(assignment.reviews)),
      hasSubmittedAttempt: true,
      auditionResultsPublished: resultsPublished,
    });

    if (!eligibility.canAdminReopen) {
      failed.push({
        assignmentId: assignment.id,
        message: eligibility.reopenBlockReason ?? "Không mở lại được.",
      });
      continue;
    }

    toReopen.push(assignment);
  }

  return { snapshotRows, toReopen, failed };
}

async function createCalibrationSnapshotsInChunks(
  tx: Prisma.TransactionClient,
  runId: string,
  rows: CalibrationSnapshotCreateInput[],
) {
  for (let offset = 0; offset < rows.length; offset += AUDITION_CALIBRATION_SNAPSHOT_CREATE_CHUNK) {
    const chunk = rows.slice(offset, offset + AUDITION_CALIBRATION_SNAPSHOT_CREATE_CHUNK);
    await tx.auditionScoreCalibrationSnapshot.createMany({
      data: chunk.map((row) => ({
        runId,
        reviewAssignmentId: row.reviewAssignmentId,
        submissionId: row.submissionId,
        reviewerId: row.reviewerId,
        attemptNumber: row.attemptNumber,
        payload: row.payload,
      })),
    });
  }
}

export type AuditionCalibrationClosePreview = {
  canClose: boolean;
  blockedReason: string | null;
  activeRunId: string | null;
  activeRunStartedAt: string | null;
  snapshotCount: number;
  eligibleCount: number;
  completeCount: number;
  incomplete: Array<{ audCode: string; submissionTitle: string; teamName: string; reason: string }>;
};

export async function previewAuditionScoreCalibrationClose(
  competitionId: string,
): Promise<AuditionCalibrationClosePreview> {
  const [activeRun, gate] = await Promise.all([
    getActiveAuditionScoreCalibrationRun(competitionId),
    assessAuditionOfficialExportGate(competitionId),
  ]);
  const snapshotCount = activeRun
    ? await prisma.auditionScoreCalibrationSnapshot.count({ where: { runId: activeRun.id } })
    : 0;
  const { canClose, blockedReason } = assessAuditionCalibrationCloseEligibility({
    hasActiveRun: Boolean(activeRun),
    gateReady: gate.ready,
    completeCount: gate.completeCount,
    eligibleCount: gate.eligibleCount,
  });
  return {
    canClose,
    blockedReason,
    activeRunId: activeRun?.id ?? null,
    activeRunStartedAt: activeRun?.startedAt.toISOString() ?? null,
    snapshotCount,
    eligibleCount: gate.eligibleCount,
    completeCount: gate.completeCount,
    incomplete: gate.incomplete,
  };
}

export async function closeActiveAuditionScoreCalibrationRun(params: {
  actorUserId: string;
  competitionId: string;
  reason: string;
  confirm: string;
}) {
  if (params.confirm !== AUDITION_CALIBRATION_CLOSE_CONFIRM) {
    throw new Error(`Gõ ${AUDITION_CALIBRATION_CLOSE_CONFIRM} để xác nhận kết thúc đợt hiệu chỉnh.`);
  }
  const reason = normalizeAuditReason(params.reason);
  const preview = await previewAuditionScoreCalibrationClose(params.competitionId);
  if (!preview.canClose || !preview.activeRunId) {
    throw new Error(preview.blockedReason ?? "Không thể kết thúc đợt hiệu chỉnh.");
  }
  const run = await getActiveAuditionScoreCalibrationRun(params.competitionId);
  if (!run || run.id !== preview.activeRunId) {
    throw new Error("Đợt hiệu chỉnh đã thay đổi — tải lại trang và xem preview.");
  }
  await prisma.auditionScoreCalibrationRun.update({
    where: { id: run.id },
    data: { status: "CLOSED", closedAt: new Date() },
  });
  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: params.competitionId,
    action: "audition.calibration_close",
    entityType: "AuditionScoreCalibrationRun",
    entityId: run.id,
    reason,
  });
  return { runId: run.id };
}

export async function getActiveAuditionScoreCalibrationRun(competitionId: string) {
  return prisma.auditionScoreCalibrationRun.findFirst({
    where: { competitionId, status: "ACTIVE" },
    orderBy: { startedAt: "desc" },
  });
}

export type AuditionCalibrationBulkPreview = {
  totalSubmissions: number;
  submittedAssignmentCount: number;
  eligibleToReopenCount: number;
  blockedCount: number;
  gapSubmissionCount: number;
  activeRunId: string | null;
  activeRunStartedAt: string | null;
  blockedSamples: Array<{ assignmentId: string; reason: string }>;
};

export async function previewAuditionScoreCalibrationBulkOpen(
  competitionId: string,
): Promise<AuditionCalibrationBulkPreview> {
  const [submissions, ranking, resultsPublished, activeRun] = await Promise.all([
    prisma.submission.count({
      where: {
        competitionId,
        deletedAt: null,
        currentVersionId: { not: null },
        status: { in: [...AUDITION_REVIEW_PIPELINE] as SubmissionStatus[] },
        registration: { status: { notIn: ["INELIGIBLE", "WITHDRAWN"] } },
      },
    }),
    rankSubmissions(competitionId),
    auditionResultsPublished(competitionId),
    getActiveAuditionScoreCalibrationRun(competitionId),
  ]);

  const assignments = await prisma.reviewAssignment.findMany({
    where: { competitionId, status: { not: "DECLINED" } },
    include: {
      reviewer: { select: { email: true, name: true } },
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
    },
  });

  let submittedAssignmentCount = 0;
  let eligibleToReopenCount = 0;
  let blockedCount = 0;
  const blockedSamples: Array<{ assignmentId: string; reason: string }> = [];

  for (const assignment of assignments) {
    const latestSubmitted = getLatestSubmittedReview(assignment.reviews);
    if (!latestSubmitted) continue;
    submittedAssignmentCount += 1;
    const eligibility = auditionReviewAdminReopenEligibility({
      hasPermission: true,
      assignmentStatus: assignment.status,
      hasActiveDraft: Boolean(getActiveDraftReview(assignment.reviews)),
      hasSubmittedAttempt: true,
      auditionResultsPublished: resultsPublished,
    });
    if (eligibility.canAdminReopen) {
      eligibleToReopenCount += 1;
    } else {
      blockedCount += 1;
      if (blockedSamples.length < 8) {
        blockedSamples.push({
          assignmentId: assignment.id,
          reason: eligibility.reopenBlockReason ?? "Không mở lại được.",
        });
      }
    }
  }

  const gapSubmissionCount = ranking.filter((row) => row.needsScoreReview && row.completedReviews === 2).length;

  return {
    totalSubmissions: submissions,
    submittedAssignmentCount,
    eligibleToReopenCount,
    blockedCount,
    gapSubmissionCount,
    activeRunId: activeRun?.id ?? null,
    activeRunStartedAt: activeRun?.startedAt.toISOString() ?? null,
    blockedSamples,
  };
}

export type AuditionCalibrationBulkApplyResult = {
  runId: string;
  reopenedCount: number;
  skippedAlreadyOpen: number;
  snapshotCount: number;
  failed: Array<{ assignmentId: string; message: string }>;
  idempotent: boolean;
};

export async function applyAuditionScoreCalibrationBulkOpen(params: {
  actorUserId: string;
  competitionId: string;
  reason: string;
  confirm: string;
}): Promise<AuditionCalibrationBulkApplyResult> {
  if (params.confirm !== AUDITION_CALIBRATION_BULK_OPEN_CONFIRM) {
    throw new Error(`Gõ ${AUDITION_CALIBRATION_BULK_OPEN_CONFIRM} để xác nhận mở đợt hiệu chỉnh.`);
  }
  const reason = normalizeAuditReason(params.reason);
  const preview = await previewAuditionScoreCalibrationBulkOpen(params.competitionId);
  if (preview.activeRunId) {
    const snapshotCount = await prisma.auditionScoreCalibrationSnapshot.count({
      where: { runId: preview.activeRunId },
    });
    if (snapshotCount === 0) {
      throw new Error(
        "Đợt hiệu chỉnh ACTIVE không hoàn chỉnh (chưa có snapshot). Liên hệ kỹ thuật trước khi thử lại.",
      );
    }
    return {
      runId: preview.activeRunId,
      reopenedCount: 0,
      skippedAlreadyOpen: preview.eligibleToReopenCount,
      snapshotCount,
      failed: [],
      idempotent: true,
    };
  }

  const resultsPublished = await auditionResultsPublished(params.competitionId);
  const assignments = (await prisma.reviewAssignment.findMany({
    where: { competitionId: params.competitionId, status: { not: "DECLINED" } },
    include: {
      reviewer: { select: { email: true, name: true } },
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
    },
  })) as AssignmentRow[];

  const reopenedAt = new Date();
  let reopenedCount = 0;
  const skippedAlreadyOpen = 0;
  const { snapshotRows, toReopen, failed } = planCalibrationBulkOpenWork(assignments, resultsPublished);

  const run = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${CALIBRATION_COMPETITION_LOCK_NS}), hashtext(${params.competitionId}))`;

    const existing = await tx.auditionScoreCalibrationRun.findFirst({
      where: { competitionId: params.competitionId, status: "ACTIVE" },
    });
    if (existing) {
      const existingSnapshots = await tx.auditionScoreCalibrationSnapshot.count({
        where: { runId: existing.id },
      });
      if (existingSnapshots === 0) {
        throw new Error(
          "Đợt hiệu chỉnh ACTIVE không hoàn chỉnh (chưa có snapshot). Liên hệ kỹ thuật trước khi thử lại.",
        );
      }
      return { run: existing, idempotent: true as const };
    }

    const createdRun = await tx.auditionScoreCalibrationRun.create({
      data: {
        competitionId: params.competitionId,
        status: "ACTIVE",
        reason,
        startedById: params.actorUserId,
        previewSummary: preview,
      },
    });

    await createCalibrationSnapshotsInChunks(tx, createdRun.id, snapshotRows);

    for (const assignment of toReopen) {
      try {
        await adminReopenAuditionReviewAssignmentInTx(tx, {
          assignmentId: assignment.id,
          reason,
          reopenedAt,
        });
        reopenedCount += 1;
      } catch (error) {
        failed.push({
          assignmentId: assignment.id,
          message: error instanceof Error ? error.message : "Lỗi mở lại.",
        });
      }
    }

    return { run: createdRun, idempotent: false as const };
  }, auditionCalibrationBulkOpenTransactionOptions);

  const snapshotCount = await prisma.auditionScoreCalibrationSnapshot.count({
    where: { runId: run.run.id },
  });

  if (!run.idempotent) {
    await writeAuditLog({
      actorUserId: params.actorUserId,
      competitionId: params.competitionId,
      action: "audition.calibration_bulk_open",
      entityType: "AuditionScoreCalibrationRun",
      entityId: run.run.id,
      reason,
      after: {
        reopenedCount,
        snapshotCount,
        failedCount: failed.length,
        preview,
      },
    });

    for (const assignment of toReopen) {
      const latestSubmitted = getLatestSubmittedReview(assignment.reviews);
      if (!latestSubmitted) continue;
      if (failed.some((item) => item.assignmentId === assignment.id)) continue;
      await writeAuditLog({
        actorUserId: params.actorUserId,
        competitionId: params.competitionId,
        action: "review.admin_reopen",
        entityType: "ReviewAssignment",
        entityId: assignment.id,
        reason,
        before: serializeReviewAttemptForAudit(latestSubmitted),
        after: {
          calibrationRunId: run.run.id,
          reopenedAt: reopenedAt.toISOString(),
        },
      });
    }
  }

  return {
    runId: run.run.id,
    reopenedCount: run.idempotent ? 0 : reopenedCount,
    skippedAlreadyOpen,
    snapshotCount,
    failed,
    idempotent: run.idempotent,
  };
}

export type ReviewerCalibrationPeerView = {
  active: boolean;
  selfPreCalibration: CalibrationAttemptSnapshotPayload | null;
  peerFrozen: CalibrationAttemptSnapshotPayload | null;
  peerCurrent: {
    totalNormalized: string;
    totalOutOfTen: string;
    overallComment: string;
    criteria: CalibrationCriterionSnapshot[];
  } | null;
  gapBeforeOutOfTen: string | null;
  gapAfterOutOfTen: string | null;
  gapNeedsReviewBefore: boolean;
  gapNeedsReviewAfter: boolean;
  statusLabel: string;
};

export async function loadReviewerCalibrationContext(params: {
  competitionId: string;
  submissionId: string;
  assignmentId: string;
  reviewerId: string;
  reviews: AssignmentRow["reviews"];
  runStartedAt: Date | null;
}): Promise<ReviewerCalibrationPeerView> {
  const run = await getActiveAuditionScoreCalibrationRun(params.competitionId);
  if (!run) {
    return {
      active: false,
      selfPreCalibration: null,
      peerFrozen: null,
      peerCurrent: null,
      gapBeforeOutOfTen: null,
      gapAfterOutOfTen: null,
      gapNeedsReviewBefore: false,
      gapNeedsReviewAfter: false,
      statusLabel: calibrationStatusLabel({
        hasActiveRun: false,
        selfHasDraft: false,
        selfSubmittedAfterRun: false,
        peerSubmittedAfterRun: false,
      }),
    };
  }

  const snapshots = await prisma.auditionScoreCalibrationSnapshot.findMany({
    where: { runId: run.id, submissionId: params.submissionId },
  });
  const selfSnap = snapshots.find((row) => row.reviewAssignmentId === params.assignmentId);
  const peerSnap = snapshots.find((row) => row.reviewAssignmentId !== params.assignmentId);
  const selfPre = (selfSnap?.payload ?? null) as CalibrationAttemptSnapshotPayload | null;
  const peerFrozen = (peerSnap?.payload ?? null) as CalibrationAttemptSnapshotPayload | null;

  const peerAssignment = await prisma.reviewAssignment.findFirst({
    where: {
      competitionId: params.competitionId,
      submissionId: params.submissionId,
      id: { not: params.assignmentId },
      status: { not: "DECLINED" },
    },
    include: {
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
    },
  });

  const peerLatest = peerAssignment ? getLatestSubmittedReview(peerAssignment.reviews) : null;
  const peerCurrent =
    peerLatest &&
    peerLatest.submittedAt &&
    peerLatest.submittedAt > run.startedAt &&
    peerLatest.attemptNumber > (peerFrozen?.attemptNumber ?? 0)
      ? {
          totalNormalized: peerLatest.totalNormalized.toString(),
          totalOutOfTen: formatScoreOutOfTen(peerLatest.totalNormalized.toString()),
          overallComment: peerLatest.overallComment,
          criteria: peerAssignment!.rubric.criteria.map((criterion) => {
            const item = peerLatest.items.find((entry) => entry.criterionId === criterion.id);
            return {
              criterionId: criterion.id,
              code: criterion.code,
              titleVi: criterion.titleVi,
              weight: criterion.weight.toString(),
              maxScore: criterion.maxScore.toString(),
              rawScore: item?.rawScore.toString() ?? "0",
            };
          }),
        }
      : null;

  const selfLatest = getLatestSubmittedReview(params.reviews);
  const selfHasDraft = Boolean(getActiveDraftReview(params.reviews));
  const selfSubmittedAfterRun = Boolean(
    selfLatest?.submittedAt && selfLatest.submittedAt > run.startedAt && selfLatest.attemptNumber > (selfPre?.attemptNumber ?? 0),
  );
  const peerSubmittedAfterRun = Boolean(peerCurrent);

  const gapBefore =
    selfPre && peerFrozen
      ? gapOutOfTenFromTotals(selfPre.totalNormalized, peerFrozen.totalNormalized)
      : null;
  const selfCurrentTotal = selfLatest?.totalNormalized.toString() ?? selfPre?.totalNormalized;
  const peerCurrentTotal = peerCurrent?.totalNormalized ?? peerFrozen?.totalNormalized;
  const gapAfter =
    selfCurrentTotal && peerCurrentTotal
      ? gapOutOfTenFromTotals(selfCurrentTotal, peerCurrentTotal)
      : null;

  return {
    active: true,
    selfPreCalibration: selfPre,
    peerFrozen,
    peerCurrent,
    gapBeforeOutOfTen: gapBefore,
    gapAfterOutOfTen: gapAfter,
    gapNeedsReviewBefore: Boolean(
      selfPre && peerFrozen && needsScoreGapReviewFromTotals(selfPre.totalNormalized, peerFrozen.totalNormalized),
    ),
    gapNeedsReviewAfter: Boolean(
      selfCurrentTotal && peerCurrentTotal && needsScoreGapReviewFromTotals(selfCurrentTotal, peerCurrentTotal),
    ),
    statusLabel: calibrationStatusLabel({
      hasActiveRun: true,
      selfHasDraft,
      selfSubmittedAfterRun,
      peerSubmittedAfterRun,
    }),
  };
}

export async function listReviewerAssignmentGapFlags(
  competitionId: string,
  submissionIds: string[],
): Promise<Map<string, boolean>> {
  const ranking = await rankSubmissions(competitionId);
  const map = new Map<string, boolean>();
  for (const row of ranking) {
    if (submissionIds.includes(row.submissionId)) {
      map.set(row.submissionId, row.needsScoreReview && row.completedReviews === 2);
    }
  }
  return map;
}
