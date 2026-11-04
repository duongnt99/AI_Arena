"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/guards";
import { getProductionCompetition } from "@/server/services/competition-service";
import { AUDITION_CALIBRATION_CLOSE_CONFIRM } from "@/server/domain/audition-score-calibration";
import {
  applyAuditionScoreCalibrationBulkOpen,
  closeActiveAuditionScoreCalibrationRun,
  previewAuditionScoreCalibrationBulkOpen,
  previewAuditionScoreCalibrationClose,
  type AuditionCalibrationClosePreview,
} from "@/server/services/audition-score-calibration-service";
import { syncAuditionCalibrationComparisonToGoogleSheets } from "@/server/services/audition-calibration-sheets-export-service";

export type CalibrationActionState =
  | {
      ok: true;
      message: string;
      preview?: Awaited<ReturnType<typeof previewAuditionScoreCalibrationBulkOpen>>;
      closePreview?: AuditionCalibrationClosePreview;
    }
  | {
      ok: false;
      message: string;
      preview?: Awaited<ReturnType<typeof previewAuditionScoreCalibrationBulkOpen>>;
      closePreview?: AuditionCalibrationClosePreview;
    };

export async function previewAuditionCalibrationBulkOpenAction(
  _prev: CalibrationActionState | null,
): Promise<CalibrationActionState> {
  await requirePermission("score:reopen");
  const competition = await getProductionCompetition();
  if (!competition) return { ok: false, message: "Chưa có cuộc thi production." };
  const preview = await previewAuditionScoreCalibrationBulkOpen(competition.id);
  return {
    ok: true,
    message: `Tổng ${preview.totalSubmissions} bài · ${preview.submittedAssignmentCount} phiếu SUBMITTED · mở lại được ${preview.eligibleToReopenCount} · chặn ${preview.blockedCount} · lệch ≥3/10: ${preview.gapSubmissionCount} bài.`,
    preview,
  };
}

export async function applyAuditionCalibrationBulkOpenAction(
  _prev: CalibrationActionState | null,
  formData: FormData,
): Promise<CalibrationActionState> {
  try {
    const user = await requirePermission("score:reopen");
    const competition = await getProductionCompetition();
    if (!competition) return { ok: false, message: "Chưa có cuộc thi production." };
    const reason = String(formData.get("reason") ?? "").trim();
    const confirm = String(formData.get("confirm") ?? "").trim();
    const result = await applyAuditionScoreCalibrationBulkOpen({
      actorUserId: user.id,
      competitionId: competition.id,
      reason,
      confirm,
    });
    revalidatePath("/admin/audition-reviewer-monitoring");
    revalidatePath("/reviewer");
    const failNote = result.failed.length > 0 ? ` · ${result.failed.length} phiếu không mở được.` : "";
    return {
      ok: true,
      message: result.idempotent
        ? `Đợt hiệu chỉnh đang ACTIVE (run ${result.runId}). Không thao tác lại.${failNote}`
        : `Đã mở ${result.reopenedCount} phiếu · snapshot ${result.snapshotCount} · run ${result.runId}.${failNote}`,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không mở đợt hiệu chỉnh." };
  }
}

export async function previewAuditionCalibrationCloseAction(
  _prev: CalibrationActionState | null,
): Promise<CalibrationActionState & { closePreview?: AuditionCalibrationClosePreview }> {
  await requirePermission("score:reopen");
  const competition = await getProductionCompetition();
  if (!competition) return { ok: false, message: "Chưa có cuộc thi production." };
  const closePreview = await previewAuditionScoreCalibrationClose(competition.id);
  const status = closePreview.canClose
    ? `Có thể kết thúc đợt ${closePreview.activeRunId} · ${closePreview.completeCount}/${closePreview.eligibleCount} bài đủ 2 phiếu · ${closePreview.snapshotCount} snapshot.`
    : closePreview.blockedReason ?? "Không thể kết thúc đợt.";
  return {
    ok: closePreview.canClose,
    message: status,
    closePreview,
  };
}

export async function closeAuditionCalibrationAction(
  _prev: CalibrationActionState | null,
  formData: FormData,
): Promise<CalibrationActionState> {
  try {
    const user = await requirePermission("score:reopen");
    const competition = await getProductionCompetition();
    if (!competition) return { ok: false, message: "Chưa có cuộc thi production." };
    const reason = String(formData.get("reason") ?? "").trim();
    const confirm = String(formData.get("confirm") ?? "").trim();
    const result = await closeActiveAuditionScoreCalibrationRun({
      actorUserId: user.id,
      competitionId: competition.id,
      reason,
      confirm,
    });
    revalidatePath("/admin/audition-reviewer-monitoring");
    revalidatePath("/reviewer");
    return { ok: true, message: `Đã kết thúc đợt hiệu chỉnh (run ${result.runId}).` };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Không đóng được đợt." };
  }
}

export type CalibrationSheetsSyncState = { ok: boolean; message: string };

export async function syncAuditionCalibrationSheetsAction(
  _prev: CalibrationSheetsSyncState,
  formData: FormData,
): Promise<CalibrationSheetsSyncState> {
  await requirePermission("review:assign");
  const competition = await getProductionCompetition();
  if (!competition) return { ok: false, message: "Chưa có cuộc thi production." };
  const sharingAck = String(formData.get("sharingAck") ?? "").trim();
  try {
    const result = await syncAuditionCalibrationComparisonToGoogleSheets({
      competitionId: competition.id,
      sharingAck,
    });
    if (!result.ok) {
      return { ok: false, message: `Thiếu cấu hình Sheets: ${result.missing.join(", ")}` };
    }
    return {
      ok: true,
      message: `Đã đồng bộ tab "${result.sheetName}" (${result.rowCount} dòng).`,
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Đồng bộ thất bại." };
  }
}
