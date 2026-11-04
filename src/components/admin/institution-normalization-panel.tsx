"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/form";
import { ManualInstitutionForm } from "@/components/admin/manual-institution-form";
import {
  applyInstitutionNormalizationAction,
  previewInstitutionNormalizationAction,
  type InstitutionNormalizationActionState,
} from "@/server/actions/institution-normalization-actions";
import type { UnstandardizedTeamRow } from "@/server/domain/institution-normalization";

const idle: InstitutionNormalizationActionState = { ok: true, message: "" };

export function InstitutionNormalizationPanel({
  total,
  genericVnu,
  otherUnstandardized,
  queue,
}: {
  total: number;
  genericVnu: number;
  otherUnstandardized: number;
  queue: UnstandardizedTeamRow[];
}) {
  const [previewState, previewAction, previewPending] = useActionState(previewInstitutionNormalizationAction, idle);
  const [applyState, applyAction, applyPending] = useActionState(applyInstitutionNormalizationAction, idle);
  const [filter, setFilter] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const changes = previewState.changes ?? [];
  const visibleQueue = useMemo(() => {
    const term = filter.trim().toLocaleLowerCase("vi");
    if (!term) return queue;
    return queue.filter((row) =>
      `${row.code} ${row.teamName} ${row.currentLabel}`.toLocaleLowerCase("vi").includes(term),
    );
  }, [filter, queue]);

  return (
    <Card>
      <h2 className="font-semibold">Chuẩn hóa trường/đơn vị</h2>
      <p className="mt-1 text-sm text-slate-600">
        Xuất các đội đang để VNU/ĐHQGHN chung hoặc chưa gắn trường chuẩn. BTC điền <code>normalized_school_code</code> rồi xem trước trước khi ghi.
      </p>
      <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
        <div>
          <dt className="text-slate-500">Tổng cần chuẩn hóa</dt>
          <dd className="font-semibold">{total}</dd>
        </div>
        <div>
          <dt className="text-slate-500">VNU/ĐHQGHN chưa xác định</dt>
          <dd className="font-semibold">{genericVnu}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Trường khác chưa chuẩn hóa</dt>
          <dd className="font-semibold">{otherUnstandardized}</dd>
        </div>
      </dl>
      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Danh sách chưa chuẩn hóa</h3>
          <Button asChild variant="outline">
            <a href="/api/admin/institution-normalization/export">Xuất Excel cần chuẩn hóa</a>
          </Button>
        </div>
        <Input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="Lọc theo mã hồ sơ hoặc tên đội"
        />
        {visibleQueue.length === 0 ? (
          <p className="text-sm text-slate-600">Không còn hồ sơ cần chuẩn hóa.</p>
        ) : (
          <ul className="max-h-96 space-y-2 overflow-y-auto text-sm">
            {visibleQueue.map((row) => (
              <li key={row.registrationId} className="rounded-xl border border-slate-200 p-3">
                <p className="font-medium">
                  {row.code} · {row.teamName}
                </p>
                <p className="text-slate-600">{row.currentLabel}</p>
                <p className="text-slate-500">{row.reason}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => setOpenId((current) => (current === row.registrationId ? null : row.registrationId))}
                >
                  Chọn trường
                </Button>
                {openId === row.registrationId ? (
                  <div className="mt-3">
                    <ManualInstitutionForm registrationId={row.registrationId} currentLabel={row.currentLabel} />
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      <form action={previewAction} className="mt-4 space-y-2 rounded-xl border border-slate-200 p-3">
        <h3 className="font-medium">Nhập kết quả chuẩn hóa</h3>
        <input type="file" name="file" accept=".xlsx" required className="block text-sm" />
        <Button type="submit" variant="outline" disabled={previewPending}>
          {previewPending ? "Đang kiểm tra…" : "Xem trước"}
        </Button>
        {previewState.message ? <p className="whitespace-pre-wrap text-sm text-slate-700">{previewState.message}</p> : null}
        {changes.length > 0 ? (
          <ul className="space-y-2 text-sm">
            {changes.slice(0, 40).map((change) => (
              <li key={`${change.teamName}-${change.toCode}`}>
                <span className="font-medium">{change.teamName}</span>
                <div className="text-slate-600">{change.fromLabel}</div>
                <div>
                  → {change.toCode} — {change.toName}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </form>
      <form action={applyAction} className="mt-3 space-y-2">
        <p className="text-sm text-slate-600">Chọn lại đúng file đã xem trước. Chỉ bấm xác nhận sau khi preview không còn lỗi.</p>
        <input type="file" name="file" accept=".xlsx" required className="block text-sm" />
        <Button type="submit" disabled={applyPending || !previewState.ok || changes.length === 0}>
          {applyPending ? "Đang ghi…" : "Xác nhận import"}
        </Button>
        {applyState.message ? <p className="text-sm text-slate-700">{applyState.message}</p> : null}
      </form>
    </Card>
  );
}
