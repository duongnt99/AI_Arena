import { prisma } from "@/lib/db/prisma";
import { toAuditionSubmissionCode } from "@/server/domain/audition-submission-code";
import {
  calibrationStatusLabel,
  gapOutOfTenFromTotals,
  needsScoreGapReviewFromTotals,
  type CalibrationAttemptSnapshotPayload,
} from "@/server/domain/audition-score-calibration";
import { formatScoreDisplay, formatScoreOutOfTen } from "@/server/domain/scoring";
import { getActiveDraftReview, getLatestSubmittedReview } from "@/server/domain/review-scoring";
import { getActiveRubric } from "@/server/services/review-service";
import {
  getActiveAuditionScoreCalibrationRun,
} from "@/server/services/audition-score-calibration-service";
import { resolveGoogleSheetsConfig, spreadsheetEditUrlForId } from "@/server/integrations/google-sheets/config";
import {
  assertDynamicSheetValuesShape,
  buildCalibrationSheetColumnWidthsPx,
  calibrationSheetColumnCount,
} from "@/server/integrations/google-sheets/calibration-sheet-layout";
import {
  fetchGoogleSheetsAccessToken,
  syncDynamicSpreadsheetTabData,
} from "@/server/integrations/google-sheets/client";

export const CALIBRATION_SHEET_TAB_NAME =
  process.env.GOOGLE_SHEETS_CALIBRATION_TAB_NAME?.trim().replace(/^["']|["']$/g, "") ||
  "BGK doi chieu hieu chinh";

type AssignmentWithReviews = {
  id: string;
  reviews: Array<{
    attemptNumber: number;
    status: "DRAFT" | "SUBMITTED";
    totalNormalized: { toString(): string };
    submittedAt: Date | null;
  }>;
};

function reviewerCalibrationResubmitState(
  assignment: AssignmentWithReviews,
  runStartedAt: Date | null,
  pre: CalibrationAttemptSnapshotPayload | undefined,
): { afterTotal: string; statusLabel: string } {
  if (!pre || !runStartedAt) {
    return { afterTotal: "", statusLabel: "—" };
  }
  if (getActiveDraftReview(assignment.reviews)) {
    return { afterTotal: "", statusLabel: "Đang hiệu chỉnh (nháp)" };
  }
  const live = getLatestSubmittedReview(assignment.reviews);
  if (
    live?.submittedAt &&
    live.submittedAt > runStartedAt &&
    live.attemptNumber > pre.attemptNumber
  ) {
    return { afterTotal: live.totalNormalized.toString(), statusLabel: "Đã nộp lại" };
  }
  return { afterTotal: "", statusLabel: "Chờ nộp lại" };
}

export function calibrationPairStatusSummary(
  r1: { statusLabel: string },
  r2: { statusLabel: string },
): string {
  if (r1.statusLabel === "Đã nộp lại" && r2.statusLabel === "Đã nộp lại") {
    return "Đã nộp lại (cả hai)";
  }
  return `R1: ${r1.statusLabel} · R2: ${r2.statusLabel}`;
}

export function assertCalibrationSheetsSharingAcknowledged(ack: string) {
  if (ack !== "RESTRICTED_OR_PRIVATE_OK") {
    throw new Error(
      "Xác nhận đã giới hạn quyền Google Sheets (Restricted hoặc chỉ Viewer BTC) trước khi đồng bộ điểm chi tiết.",
    );
  }
}

export async function buildCalibrationComparisonMatrix(competitionId: string): Promise<{
  values: string[][];
  columnCount: number;
}> {
  const rubric = await getActiveRubric(competitionId, "AUDITION");
  if (!rubric) throw new Error("Chưa có rubric Audition.");
  const criteria = rubric.criteria;
  const run = await getActiveAuditionScoreCalibrationRun(competitionId);

  const snapshots = run
    ? await prisma.auditionScoreCalibrationSnapshot.findMany({ where: { runId: run.id } })
    : [];

  const bySubmission = new Map<string, CalibrationAttemptSnapshotPayload[]>();
  for (const row of snapshots) {
    const payload = row.payload as CalibrationAttemptSnapshotPayload;
    const list = bySubmission.get(row.submissionId) ?? [];
    list.push(payload);
    bySubmission.set(row.submissionId, list);
  }

  const assignments = await prisma.reviewAssignment.findMany({
    where: { competitionId, status: { not: "DECLINED" } },
    include: {
      reviewer: { select: { email: true, name: true } },
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
    },
    orderBy: [{ submissionId: "asc" }, { createdAt: "asc" }],
  });

  const bySub = new Map<string, typeof assignments>();
  for (const item of assignments) {
    const list = bySub.get(item.submissionId) ?? [];
    list.push(item);
    bySub.set(item.submissionId, list);
  }

  const rubricHeaders = criteria.flatMap((c) => [
    `${c.titleVi} R1 (/${c.maxScore})`,
    `${c.titleVi} R2 (/${c.maxScore})`,
  ]);

  const header = [
    "Mã AUD",
    "Reviewer 1",
    "Email R1",
    "Reviewer 2",
    "Email R2",
    ...rubricHeaders,
    "Tổng R1 trước HC (/100)",
    "Tổng R2 trước HC (/100)",
    "Chênh trước HC (/10)",
    "Tổng R1 sau HC (/100)",
    "Tổng R2 sau HC (/100)",
    "Chênh sau HC (/10)",
    "Trạng thái hiệu chỉnh",
    "Cập nhật",
  ];

  const rows: string[][] = [header];
  const updatedAt = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

  for (const [submissionId, pair] of bySub) {
    if (pair.length < 2) continue;
    const [a, b] = pair.slice(0, 2);
    const aud = toAuditionSubmissionCode(submissionId);
    const pre = bySubmission.get(submissionId) ?? [];
    const preA = pre.find((p) => p.reviewAssignmentId === a.id);
    const preB = pre.find((p) => p.reviewAssignmentId === b.id);

    const stateA = reviewerCalibrationResubmitState(a, run?.startedAt ?? null, preA);
    const stateB = reviewerCalibrationResubmitState(b, run?.startedAt ?? null, preB);
    const afterA = stateA.afterTotal;
    const afterB = stateB.afterTotal;

    const preTotalA = preA?.totalNormalized ?? "";
    const preTotalB = preB?.totalNormalized ?? "";
    const gapBefore =
      preTotalA && preTotalB ? gapOutOfTenFromTotals(preTotalA, preTotalB) : "";
    const gapAfter = afterA && afterB ? gapOutOfTenFromTotals(afterA, afterB) : "";

    const rubricCells: string[] = [];
    for (const criterion of criteria) {
      const r1 = preA?.criteria.find((c) => c.criterionId === criterion.id)?.rawScore ?? "";
      const r2 = preB?.criteria.find((c) => c.criterionId === criterion.id)?.rawScore ?? "";
      rubricCells.push(r1, r2);
    }

    const status = run
      ? calibrationPairStatusSummary(stateA, stateB)
      : calibrationStatusLabel({
          hasActiveRun: false,
          selfHasDraft: false,
          selfSubmittedAfterRun: false,
          peerSubmittedAfterRun: false,
        });

    rows.push([
      aud,
      a.reviewer.name?.trim() || a.reviewer.email,
      a.reviewer.email,
      b.reviewer.name?.trim() || b.reviewer.email,
      b.reviewer.email,
      ...rubricCells,
      preTotalA ? `${formatScoreDisplay(preTotalA)}/100 (${formatScoreOutOfTen(preTotalA)}/10)` : "",
      preTotalB ? `${formatScoreDisplay(preTotalB)}/100 (${formatScoreOutOfTen(preTotalB)}/10)` : "",
      gapBefore ? `${gapBefore}/10${needsScoreGapReviewFromTotals(preTotalA, preTotalB) ? " ⚠" : ""}` : "",
      afterA ? `${formatScoreDisplay(afterA)}/100 (${formatScoreOutOfTen(afterA)}/10)` : "",
      afterB ? `${formatScoreDisplay(afterB)}/100 (${formatScoreOutOfTen(afterB)}/10)` : "",
      gapAfter ? `${gapAfter}/10` : "",
      status,
      updatedAt,
    ]);
  }

  const columnCount = calibrationSheetColumnCount(criteria.length);
  if (header.length !== columnCount) {
    throw new Error(`Calibration header column mismatch (${header.length} vs ${columnCount}).`);
  }
  assertDynamicSheetValuesShape(rows);
  return { values: rows, columnCount };
}

export async function syncAuditionCalibrationComparisonToGoogleSheets(params: {
  competitionId: string;
  sharingAck: string;
}) {
  assertCalibrationSheetsSharingAcknowledged(params.sharingAck);
  const resolved = resolveGoogleSheetsConfig();
  if (!resolved.ok) {
    return { ok: false as const, missing: resolved.missing };
  }
  const config = resolved.config;
  const rubric = await getActiveRubric(params.competitionId, "AUDITION");
  if (!rubric) throw new Error("Chưa có rubric Audition.");
  const { values, columnCount } = await buildCalibrationComparisonMatrix(params.competitionId);
  const columnWidthsPx = buildCalibrationSheetColumnWidthsPx(rubric.criteria.length);
  const accessToken = await fetchGoogleSheetsAccessToken(config);
  const update = await syncDynamicSpreadsheetTabData({
    accessToken,
    spreadsheetId: config.spreadsheetId,
    sheetName: CALIBRATION_SHEET_TAB_NAME,
    values,
    columnCount,
    columnWidthsPx,
  });
  return {
    ok: true as const,
    rowCount: values.length - 1,
    spreadsheetId: config.spreadsheetId,
    spreadsheetUrl: spreadsheetEditUrlForId(config.spreadsheetId),
    sheetName: CALIBRATION_SHEET_TAB_NAME,
    updatedRange: update.updatedRange ?? null,
    clearedBelowRow: update.clearedBelowRow,
  };
}
