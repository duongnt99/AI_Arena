"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import {
  applyReviewerScoresImportAction,
  previewReviewerScoresImportAction,
  type ReviewerScoreImportActionState,
} from "@/server/actions/reviewer-export-import-actions";

const idle: ReviewerScoreImportActionState = { ok: true, message: "" };

export function ReviewerExportImportPanel() {
  const [previewState, previewAction, previewPending] = useActionState(
    previewReviewerScoresImportAction,
    idle,
  );
  const [applyState, applyAction, applyPending] = useActionState(
    applyReviewerScoresImportAction,
    idle,
  );

  return (
    <div className="mt-6 space-y-6 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
      <div>
        <h2 className="text-lg font-semibold">Xuất / nhập offline</h2>
        <p className="mt-1 text-sm text-slate-600">
          Chỉ các bài được phân công cho bạn, mã <code className="font-mono">AUD-xxxxx</code>. Import chỉ
          lưu nháp — Submit vẫn thực hiện trên từng phiếu.
        </p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Button asChild variant="outline" size="sm">
          <a href="/api/reviewer/submissions/export">Xuất Excel hồ sơ</a>
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href="/api/reviewer/submissions/download-zip">Tải hồ sơ (.zip)</a>
        </Button>
        <Button asChild variant="outline" size="sm">
          <a href="/api/reviewer/scores/export">Xuất phiếu chấm Excel</a>
        </Button>
      </div>

      <div className="space-y-4 border-t border-slate-200 pt-4">
        <h3 className="font-medium">Import điểm từ Excel</h3>
        <form action={previewAction} className="space-y-3">
          <input type="file" name="file" accept=".xlsx" required className="block text-sm" />
          <Button type="submit" variant="outline" size="sm" disabled={previewPending}>
            {previewPending ? "Đang kiểm tra…" : "Xem trước & validate"}
          </Button>
          {previewState.message ? (
            <p
              className={previewState.ok ? "text-sm text-emerald-700" : "text-sm text-amber-800"}
              role="status"
            >
              {previewState.message}
            </p>
          ) : null}
          {previewState.preview?.rows.some((r) => r.errors.length > 0) ? (
            <ul className="max-h-48 overflow-y-auto text-sm text-red-700">
              {previewState.preview.rows
                .filter((r) => r.errors.length > 0)
                .slice(0, 20)
                .map((row) => (
                  <li key={row.rowNumber}>
                    Dòng {row.rowNumber} ({row.submissionCode || "—"}): {row.errors.join("; ")}
                  </li>
                ))}
            </ul>
          ) : null}
          {previewState.preview?.rows.some((r) => r.valid && r.action !== "skip" && r.action !== "error") ? (
            <div className="overflow-x-auto">
              <table className="min-w-full text-left text-xs">
                <thead>
                  <tr className="border-b">
                    <th className="p-1">AUD</th>
                    <th className="p-1">Tổng (server)</th>
                    <th className="p-1">Nhận xét (xem trước)</th>
                    <th className="p-1">Hành động</th>
                  </tr>
                </thead>
                <tbody>
                  {previewState.preview.rows
                    .filter((r) => r.action !== "skip")
                    .map((row) => (
                      <tr key={row.rowNumber} className="border-b border-slate-100">
                        <td className="p-1 font-mono">{row.submissionCode}</td>
                        <td className="p-1">{row.totalNormalized || "—"}</td>
                        <td className="max-w-xs p-1 whitespace-pre-wrap text-slate-700">
                          {row.comment
                            ? row.comment.length > 120
                              ? `${row.comment.slice(0, 120)}…`
                              : row.comment
                            : "—"}
                        </td>
                        <td className="p-1">{row.action}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </form>

        <form action={applyAction} className="space-y-3">
          <input type="file" name="file" accept=".xlsx" required className="block text-sm" />
          <Button type="submit" size="sm" disabled={applyPending}>
            {applyPending ? "Đang lưu nháp…" : "Xác nhận lưu nháp"}
          </Button>
          <p className="text-xs text-slate-500">
            Chọn lại cùng file sau preview. Chỉ các dòng hợp lệ được ghi; phiếu đã Submit/khóa không bị ghi đè.
          </p>
          {applyState.message ? (
            <p className={applyState.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"} role="status">
              {applyState.message}
            </p>
          ) : null}
        </form>
      </div>
    </div>
  );
}
