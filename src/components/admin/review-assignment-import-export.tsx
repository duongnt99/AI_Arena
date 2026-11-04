"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  applyReviewAssignmentImportAction,
  previewReviewAssignmentImportAction,
  type ReviewImportActionState,
} from "@/server/actions/review-assignment-import-actions";

const idle: ReviewImportActionState = { ok: true, message: "" };

export function ReviewAssignmentImportExportPanel() {
  const [previewState, previewAction, previewPending] = useActionState(
    previewReviewAssignmentImportAction,
    idle,
  );
  const [applyState, applyAction, applyPending] = useActionState(
    applyReviewAssignmentImportAction,
    idle,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline">
          <a href="/api/admin/review-assignments/export">Export phân công Reviewer</a>
        </Button>
      </div>
      <p className="text-sm text-slate-600">
        File Excel nội bộ BTC (có tên đội/trường). Reviewer trên hệ thống chỉ thấy mã{" "}
        <code>AUD-xxxxx</code>. Blind review ẩn metadata do platform quản lý; nếu thí sinh ghi tên/trường/logo
        trong PDF/video thì hệ thống không tự xóa.
      </p>
      <form action={previewAction} className="space-y-3 rounded-xl border border-slate-200 p-4">
        <h3 className="font-semibold">Import phân công Reviewer</h3>
        <input type="file" name="file" accept=".xlsx" required className="block text-sm" />
        <Button type="submit" variant="outline" disabled={previewPending}>
          {previewPending ? "Đang kiểm tra…" : "Xem trước & validate"}
        </Button>
        {previewState.message ? (
          <p className={previewState.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"} role="status">
            {previewState.message}
          </p>
        ) : null}
        {previewState.preview && !previewState.preview.ok ? (
          <ul className="text-sm text-red-700">
            {previewState.preview.issues.map((issue) => (
              <li key={`${issue.rowNumber}-${issue.message}`}>
                Dòng {issue.rowNumber}: {issue.message}
              </li>
            ))}
          </ul>
        ) : null}
      </form>
      <form action={applyAction} className="space-y-3">
        <input type="file" name="file" accept=".xlsx" required className="block text-sm" />
        <Button type="submit" disabled={applyPending}>
          {applyPending ? "Đang áp dụng…" : "Xác nhận import"}
        </Button>
        <p className="text-xs text-slate-500">
          Chọn lại cùng file .xlsx sau khi preview hợp lệ. Import không ghi đè reviewer đã có nháp hoặc đã nộp.
        </p>
        {applyState.message ? (
          <p className={applyState.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"} role="status">
            {applyState.message}
          </p>
        ) : null}
      </form>
    </div>
  );
}
