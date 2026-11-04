"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import {
  confirmBulkReviewSubmitAction,
  previewBulkReviewSubmitAction,
  type ReviewerBulkSubmitActionState,
} from "@/server/actions/reviewer-bulk-submit-actions";
import type { BulkSubmitPreview } from "@/server/services/reviewer-bulk-submit-service";

export function ReviewerBulkSubmitPanel() {
  const [preview, setPreview] = useState<BulkSubmitPreview | null>(null);
  const [message, setMessage] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [resultRows, setResultRows] = useState<
    Array<{ assignmentId: string; submissionCode: string; ok: boolean; message: string }>
  >([]);
  const [pending, startTransition] = useTransition();
  const [confirmPending, startConfirm] = useTransition();

  function runPreview() {
    setError("");
    setMessage("");
    setResultRows([]);
    startTransition(async () => {
      const state = await previewBulkReviewSubmitAction();
      if (!state.ok) {
        setError(state.message);
        setPreview(null);
        return;
      }
      setPreview(state.preview ?? null);
      setMessage(state.message ?? "");
    });
  }

  function runConfirm() {
    if (!preview || preview.eligible.length === 0) return;
    setError("");
    startConfirm(async () => {
      const formData = new FormData();
      formData.set("assignmentIds", JSON.stringify(preview.eligible.map((item) => item.assignmentId)));
      const state = await confirmBulkReviewSubmitAction(formData);
      if (!state.ok) {
        setError(state.message);
        return;
      }
      setMessage(state.message ?? "");
      setResultRows(state.results ?? []);
      setPreview(null);
    });
  }

  return (
    <div className="mt-6 space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div>
        <h2 className="text-lg font-semibold">Nộp tất cả phiếu chấm hợp lệ</h2>
        <p className="mt-1 text-sm text-slate-600">
          Chỉ các phiếu có nháp hợp lệ (đủ điểm, nhận xét, chưa khóa) được nộp. Import Excel vẫn chỉ lưu nháp.
        </p>
      </div>
      <Button type="button" variant="outline" size="sm" disabled={pending || confirmPending} onClick={runPreview}>
        {pending ? "Đang kiểm tra…" : "Xem trước phiếu có thể nộp"}
      </Button>
      {message ? <p className="text-sm text-emerald-800" role="status">{message}</p> : null}
      {error ? <p className="text-sm text-red-700" role="alert">{error}</p> : null}
      {preview ? (
        <div className="space-y-3 text-sm">
          <ul className="list-disc pl-5 text-slate-700">
            <li>Đủ điều kiện: {preview.eligible.length}</li>
            <li>Thiếu điểm / lỗi: {preview.invalid.length}</li>
            <li>Đã nộp / khóa: {preview.alreadySubmitted.length + preview.locked.length}</li>
          </ul>
          {preview.eligible.length > 0 ? (
            <div className="max-h-48 overflow-y-auto rounded border border-slate-200">
              <table className="min-w-full text-left text-xs">
                <thead>
                  <tr className="border-b bg-slate-50">
                    <th className="p-2">AUD</th>
                    <th className="p-2">Tổng dự kiến</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.eligible.map((row) => (
                    <tr key={row.assignmentId} className="border-b border-slate-100">
                      <td className="p-2 font-mono">{row.submissionCode}</td>
                      <td className="p-2">{row.expectedTotal ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <Button
            type="button"
            size="sm"
            disabled={confirmPending || preview.eligible.length === 0}
            onClick={runConfirm}
          >
            {confirmPending ? "Đang nộp…" : "Xác nhận nộp tất cả phiếu hợp lệ"}
          </Button>
        </div>
      ) : null}
      {resultRows.length > 0 ? (
        <ul className="max-h-40 overflow-y-auto text-xs">
          {resultRows.map((row) => (
            <li key={row.assignmentId} className={row.ok ? "text-emerald-800" : "text-red-700"}>
              {row.submissionCode}: {row.message}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
