"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/form";
import {
  applyOfficialScoresImportAction,
  previewOfficialScoresImportAction,
  type OfficialScoresActionState,
} from "@/server/actions/audition-official-scores-actions";
import { AUDITION_OFFICIAL_APPLY_CONFIRM } from "@/lib/audition-official-scores-constants";

const idle: OfficialScoresActionState = { ok: true, message: "" };

export function AuditionOfficialScoresPanel(props: {
  gate: {
    ready: boolean;
    eligibleCount: number;
    completeCount: number;
    incomplete: Array<{ audCode: string; reason: string }>;
  };
  hasActiveNormalized: boolean;
  hasActiveCalibration: boolean;
}) {
  const [previewState, previewAction, previewPending] = useActionState(
    previewOfficialScoresImportAction,
    idle,
  );
  const [applyState, applyAction, applyPending] = useActionState(applyOfficialScoresImportAction, idle);

  const preview = previewState.preview;

  return (
    <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
      <h2 className="font-semibold text-emerald-950">Điểm chuẩn hóa BTC (xếp hạng chính thức)</h2>
      <p className="mt-1 text-sm text-emerald-900/90">
        Xuất Excel tổng hợp khi mọi bài có 2 phiếu SUBMITTED. Import điểm chuẩn cuối (0–100) — ranking dùng{" "}
        <strong>ADMIN_NORMALIZED</strong>, không sửa điểm Reviewer.
      </p>
      {props.hasActiveNormalized ? (
        <p className="mt-2 text-sm font-medium text-emerald-800">Đã kích hoạt bảng điểm chuẩn BTC.</p>
      ) : null}
      {props.hasActiveCalibration ? (
        <p className="mt-2 text-sm text-amber-900">
          Đang có đợt hiệu chỉnh ACTIVE — kết thúc hiệu chỉnh trước khi chốt điểm BTC.
        </p>
      ) : null}
      <p className="mt-2 text-sm text-slate-700">
        Tiến độ chốt: {props.gate.completeCount}/{props.gate.eligibleCount} bài đủ 2 phiếu SUBMITTED.
      </p>
      {!props.gate.ready && props.gate.incomplete.length > 0 ? (
        <ul className="mt-2 max-h-32 overflow-y-auto text-xs text-amber-900">
          {props.gate.incomplete.slice(0, 12).map((row) => (
            <li key={row.audCode}>{row.audCode}: {row.reason}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-3 flex flex-wrap gap-2">
        <Link
          href="/api/admin/audition-official-scores/export"
          className="inline-flex rounded-md bg-slate-900 px-3 py-2 text-sm text-white hover:bg-slate-800"
        >
          Xuất Excel tổng hợp điểm Audition
        </Link>
        <Link
          href="/api/admin/audition-official-scores/import-template"
          className="inline-flex rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800"
        >
          Tải file mẫu Import (4 cột)
        </Link>
      </div>

      <form action={previewAction} className="mt-4 space-y-3 border-t border-emerald-200 pt-4">
        <p className="text-sm font-medium text-emerald-950">Nhập điểm chuẩn hóa của BTC</p>
        <div>
          <Label htmlFor="official-file">File Excel (.xlsx)</Label>
          <Input id="official-file" name="file" type="file" accept=".xlsx" required className="mt-1" />
        </div>
        <Button type="submit" variant="outline" size="sm" disabled={previewPending}>
          {previewPending ? "Đang kiểm tra…" : "Preview & Validate"}
        </Button>
        {previewState.message ? (
          <p className={previewState.ok ? "text-sm text-emerald-800" : "text-sm text-red-800"} role="status">
            {previewState.message}
          </p>
        ) : null}
      </form>

      {preview?.rows.length ? (
        <div className="mt-3 overflow-x-auto rounded border border-slate-200 bg-white">
          <table className="min-w-full text-xs">
            <thead>
              <tr className="bg-slate-100 text-left">
                <th className="p-2">ID</th>
                <th className="p-2">TB 2 BGK</th>
                <th className="p-2">Điểm BTC</th>
                <th className="p-2">Δ</th>
                <th className="p-2">Hạng cũ</th>
                <th className="p-2">Hạng mới</th>
              </tr>
            </thead>
            <tbody>
              {preview.rows.slice(0, 30).map((row) => (
                <tr key={row.audCode} className="border-t border-slate-100">
                  <td className="p-2 font-mono">{row.audCode}</td>
                  <td className="p-2 tabular-nums">{row.reviewerAverage ?? "—"}</td>
                  <td className="p-2 tabular-nums">{row.normalizedScore}</td>
                  <td className="p-2 tabular-nums">{row.delta ?? "—"}</td>
                  <td className="p-2">{row.oldRank ?? "—"}</td>
                  <td className="p-2">{row.newRank ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {preview.rows.length > 30 ? (
            <p className="p-2 text-xs text-slate-500">… và {preview.rows.length - 30} dòng khác</p>
          ) : null}
        </div>
      ) : null}

      {preview?.ok ? (
        <form action={applyAction} className="mt-4 space-y-3 border-t border-emerald-200 pt-4">
          <input type="hidden" name="expectedFingerprint" value={preview.currentFingerprint} />
          <div>
            <Label htmlFor="official-apply-file">Upload lại cùng file để áp dụng</Label>
            <Input id="official-apply-file" name="file" type="file" accept=".xlsx" required className="mt-1" />
          </div>
          <div>
            <Label htmlFor="official-reason">Lý do / quy tắc chuẩn hóa</Label>
            <Textarea id="official-reason" name="reason" required rows={2} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="official-confirm">Gõ {AUDITION_OFFICIAL_APPLY_CONFIRM}</Label>
            <Input id="official-confirm" name="confirm" required className="mt-1 max-w-xs font-mono" />
          </div>
          <Button type="submit" disabled={applyPending}>
            {applyPending ? "Đang áp dụng…" : "Kích hoạt bảng điểm chuẩn BTC"}
          </Button>
          {applyState.message ? (
            <p className={applyState.ok ? "text-sm text-emerald-800" : "text-sm text-red-800"} role="status">
              {applyState.message}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
