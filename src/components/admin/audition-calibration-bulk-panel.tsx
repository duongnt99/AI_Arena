"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import { AUDITION_CALIBRATION_CLOSE_CONFIRM } from "@/server/domain/audition-score-calibration";
import type { AuditionCalibrationClosePreview } from "@/server/services/audition-score-calibration-service";
import {
  applyAuditionCalibrationBulkOpenAction,
  closeAuditionCalibrationAction,
  previewAuditionCalibrationBulkOpenAction,
  previewAuditionCalibrationCloseAction,
  syncAuditionCalibrationSheetsAction,
  type CalibrationActionState,
  type CalibrationSheetsSyncState,
} from "@/server/actions/audition-score-calibration-actions";

const previewIdle: CalibrationActionState = { ok: true, message: "" };
const applyIdle: CalibrationActionState = { ok: true, message: "" };
const sheetsIdle: CalibrationSheetsSyncState = { ok: true, message: "" };
const closePreviewIdle: CalibrationActionState = { ok: true, message: "" };
const closeIdle: CalibrationActionState = { ok: true, message: "" };

export function AuditionCalibrationBulkPanel(props: {
  sheetsConfigured: boolean;
  initialClosePreview: AuditionCalibrationClosePreview | null;
}) {
  const [previewState, previewAction, previewPending] = useActionState(
    previewAuditionCalibrationBulkOpenAction,
    previewIdle,
  );
  const [applyState, applyAction, applyPending] = useActionState(
    applyAuditionCalibrationBulkOpenAction,
    applyIdle,
  );
  const [sheetsState, sheetsAction, sheetsPending] = useActionState(
    syncAuditionCalibrationSheetsAction,
    sheetsIdle,
  );
  const [closePreviewState, closePreviewAction, closePreviewPending] = useActionState(
    previewAuditionCalibrationCloseAction,
    closePreviewIdle,
  );
  const [closeState, closeAction, closePending] = useActionState(closeAuditionCalibrationAction, closeIdle);

  const closePreview = closePreviewState.closePreview ?? props.initialClosePreview;
  const showCloseSection = Boolean(closePreview?.activeRunId);

  return (
    <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-4">
      <h2 className="font-semibold text-violet-950">Hiệu chỉnh điểm Audition (Score Calibration)</h2>
      <p className="mt-1 text-sm text-violet-900/90">
        Mở lại hàng loạt phiếu đã SUBMITTED để reviewer đối chiếu và nộp lại. Hệ thống lưu snapshot điểm/nhận xét
        trước hiệu chỉnh; không xóa lịch sử Submit. Cần quyền <code>score:reopen</code>.
      </p>

      <form action={previewAction} className="mt-3">
        <Button type="submit" variant="outline" size="sm" disabled={previewPending}>
          {previewPending ? "Đang tính preview…" : "Xem preview mở lại toàn bộ"}
        </Button>
      </form>
      {previewState.message ? (
        <p className={previewState.ok ? "mt-2 text-sm text-emerald-800" : "mt-2 text-sm text-red-800"} role="status">
          {previewState.message}
        </p>
      ) : null}
      {previewState.preview ? (
        <ul className="mt-2 list-inside list-disc text-sm text-violet-950">
          <li>Phiếu SUBMITTED: {previewState.preview.submittedAssignmentCount}</li>
          <li>Đủ điều kiện mở lại: {previewState.preview.eligibleToReopenCount}</li>
          <li>Bị chặn: {previewState.preview.blockedCount}</li>
          <li>Bài lệch ≥ 3.0/10: {previewState.preview.gapSubmissionCount}</li>
          {previewState.preview.activeRunId ? (
            <li>
              Đợt ACTIVE: <code>{previewState.preview.activeRunId}</code>
            </li>
          ) : null}
        </ul>
      ) : null}

      <form action={applyAction} className="mt-4 space-y-3 border-t border-violet-200 pt-4">
        <p className="text-sm font-medium text-violet-950">Mở lại toàn bộ phiếu chấm để hiệu chỉnh</p>
        <div>
          <Label htmlFor="calibration-reason">Lý do (bắt buộc)</Label>
          <Textarea id="calibration-reason" name="reason" required rows={2} className="mt-1" />
        </div>
        <div>
          <Label htmlFor="calibration-confirm">Gõ HIEU_CHINH để xác nhận</Label>
          <Input id="calibration-confirm" name="confirm" required className="mt-1 max-w-xs font-mono" />
        </div>
        <Button type="submit" disabled={applyPending}>
          {applyPending ? "Đang mở…" : "Mở lại toàn bộ phiếu chấm để hiệu chỉnh"}
        </Button>
        {applyState.message ? (
          <p className={applyState.ok ? "text-sm text-emerald-800" : "text-sm text-red-800"} role="status">
            {applyState.message}
          </p>
        ) : null}
      </form>

      {showCloseSection ? (
        <div className="mt-4 space-y-3 border-t border-violet-200 pt-4">
          <p className="text-sm font-medium text-violet-950">Kết thúc đợt hiệu chỉnh</p>
          <p className="text-xs text-violet-900/90">
            Chỉ đóng khi toàn bộ bài eligible đã có 2 phiếu SUBMITTED hợp lệ. Sau khi đóng, reviewer không còn panel
            đối chiếu chéo; BTC có thể chốt điểm chuẩn hóa. Snapshot và lịch sử chấm được giữ nguyên.
          </p>
          <form action={closePreviewAction}>
            <Button type="submit" variant="outline" size="sm" disabled={closePreviewPending}>
              {closePreviewPending ? "Đang tính preview…" : "Xem preview kết thúc đợt"}
            </Button>
          </form>
          {closePreviewState.message ? (
            <p
              className={closePreviewState.ok ? "text-sm text-emerald-800" : "text-sm text-amber-900"}
              role="status"
            >
              {closePreviewState.message}
            </p>
          ) : null}
          {closePreview ? (
            <ul className="list-inside list-disc text-sm text-violet-950">
              <li>Run ACTIVE: <code>{closePreview.activeRunId}</code></li>
              <li>
                Tiến độ: {closePreview.completeCount}/{closePreview.eligibleCount} bài đủ 2 phiếu SUBMITTED
              </li>
              <li>Snapshot đã lưu: {closePreview.snapshotCount}</li>
              {!closePreview.canClose && closePreview.blockedReason ? (
                <li className="text-amber-900">{closePreview.blockedReason}</li>
              ) : null}
            </ul>
          ) : null}
          <form action={closeAction} className="space-y-3">
            <div>
              <Label htmlFor="calibration-close-reason">Lý do kết thúc (bắt buộc)</Label>
              <Textarea id="calibration-close-reason" name="reason" required rows={2} className="mt-1" />
            </div>
            <div>
              <Label htmlFor="calibration-close-confirm">
                Gõ {AUDITION_CALIBRATION_CLOSE_CONFIRM} để xác nhận
              </Label>
              <Input
                id="calibration-close-confirm"
                name="confirm"
                required
                className="mt-1 max-w-md font-mono"
                autoComplete="off"
              />
            </div>
            <Button type="submit" variant="destructive" disabled={closePending || !closePreview?.canClose}>
              {closePending ? "Đang kết thúc…" : "Kết thúc đợt hiệu chỉnh"}
            </Button>
            {closeState.message ? (
              <p className={closeState.ok ? "text-sm text-emerald-800" : "text-sm text-red-800"} role="status">
                {closeState.message}
              </p>
            ) : null}
          </form>
        </div>
      ) : null}

      <form action={sheetsAction} className="mt-4 space-y-2 border-t border-violet-200 pt-4">
        <p className="text-sm font-medium text-violet-950">Đồng bộ bảng đối chiếu chi tiết (Google Sheets)</p>
        <p className="text-xs text-rose-900">
          Tab riêng có điểm rubric chi tiết. Xác nhận spreadsheet đã giới hạn quyền (không public link) trước khi sync.
        </p>
        <div>
          <Label htmlFor="sharing-ack">Gõ RESTRICTED_OR_PRIVATE_OK nếu đã giới hạn quyền Sheets</Label>
          <Input id="sharing-ack" name="sharingAck" className="mt-1 max-w-md font-mono" />
        </div>
        <Button type="submit" size="sm" variant="outline" disabled={sheetsPending || !props.sheetsConfigured}>
          {sheetsPending ? "Đang đồng bộ…" : "Đồng bộ tab đối chiếu hiệu chỉnh"}
        </Button>
        {sheetsState.message ? (
          <p className={sheetsState.ok ? "text-sm text-emerald-800" : "text-sm text-red-800"} role="status">
            {sheetsState.message}
          </p>
        ) : null}
      </form>
    </div>
  );
}
