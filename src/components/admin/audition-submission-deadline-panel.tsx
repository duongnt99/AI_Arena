"use client";

import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useEffect, useMemo, useState, useTransition } from "react";
import { toast } from "sonner";
import type { CompetitionSettings } from "@/config/competition-settings";
import { APP_TIMEZONE, formatDateTime, formatDateTimeSeconds, toDatetimeLocalInputSeconds } from "@/lib/dates";
import {
  addDaysToSubmissionCloseLocalEnd,
  buildSubmissionDeadlineView,
  submissionGatePhaseLabel,
} from "@/server/domain/submission-deadline";
import { confirmGlobalSubmissionDeadlineAction } from "@/server/actions/admin-submission-deadline-actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";

type AuditRow = {
  id: string;
  action: string;
  reason: string | null;
  createdAt: string;
  actorLabel: string;
  after: Record<string, unknown> | null;
};

export function AuditionSubmissionDeadlinePanel({
  settings,
  auditRows,
}: {
  settings: CompetitionSettings;
  auditRows: AuditRow[];
}) {
  const liveView = useMemo(
    () =>
      buildSubmissionDeadlineView({
        now: new Date(),
        settings: {
          submissionOpenAt: settings.submissionOpenAt,
          submissionCloseAt: settings.submissionCloseAt,
          submissionEnabled: settings.submissionEnabled,
        },
        override: null,
      }),
    [settings],
  );
  const persistedCloseIso = settings.submissionCloseAt ?? "";
  const [draftLocal, setDraftLocal] = useState(() =>
    toDatetimeLocalInputSeconds(settings.submissionCloseAt),
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmReason, setConfirmReason] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    setDraftLocal(toDatetimeLocalInputSeconds(settings.submissionCloseAt));
  }, [settings.submissionCloseAt]);

  const draftChanged = draftLocal !== toDatetimeLocalInputSeconds(persistedCloseIso);

  function applyDraftFromIso(iso: string) {
    setDraftLocal(toDatetimeLocalInputSeconds(iso));
  }

  function shiftDays(days: number) {
    const base = persistedCloseIso || new Date().toISOString();
    try {
      applyDraftFromIso(addDaysToSubmissionCloseLocalEnd(base, days));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không tính được hạn mới.");
    }
  }

  function confirmDeadline() {
    const reason = confirmReason.trim();
    if (reason.length < 3) {
      toast.error("Nhập lý do thay đổi (ít nhất 3 ký tự).");
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.set("submissionCloseAt", draftLocal);
      formData.set("reason", reason);
      const result = await confirmGlobalSubmissionDeadlineAction(formData);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      setConfirmOpen(false);
      setConfirmReason("");
    });
  }

  return (
    <div className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-slate-50/80 p-4">
      <div>
        <h3 className="text-sm font-semibold text-slate-900">Audition submission — hạn nộp toàn cuộc thi</h3>
        <p className="mt-1 text-xs text-slate-600">Múi giờ: {APP_TIMEZONE}</p>
      </div>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-slate-500">Trạng thái cổng</dt>
          <dd className="font-semibold text-slate-900">{submissionGatePhaseLabel(liveView.phase)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Mở từ</dt>
          <dd>{formatDateTime(settings.submissionOpenAt)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Deadline hiện tại (đang áp dụng)</dt>
          <dd>{formatDateTimeSeconds(settings.submissionCloseAt)}</dd>
        </div>
        <div>
          <dt className="text-slate-500">Cổng nộp bài</dt>
          <dd>{settings.submissionEnabled ? "Bật (submissionEnabled)" : "Tắt"}</dd>
        </div>
      </dl>

      <div>
        <Label htmlFor="submissionCloseAtDraft">Hạn nộp (draft — chưa lưu production)</Label>
        <Input
          id="submissionCloseAtDraft"
          type="datetime-local"
          step={1}
          value={draftLocal}
          onChange={(event) => setDraftLocal(event.target.value)}
          className="mt-1 max-w-md"
        />
        {draftChanged ? (
          <p className="mt-1 text-xs text-amber-700">Draft khác deadline production. Bấm xác nhận để lưu.</p>
        ) : (
          <p className="mt-1 text-xs text-slate-500">Trùng deadline đang áp dụng.</p>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => shiftDays(1)}>
          +1 ngày
        </Button>
        <Button type="button" size="sm" variant="outline" onClick={() => shiftDays(2)}>
          +2 ngày
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            const input = document.getElementById("submissionCloseAtDraft") as HTMLInputElement | null;
            input?.showPicker?.();
            input?.focus();
          }}
        >
          Chọn ngày giờ khác
        </Button>
        <AlertDialog.Root open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialog.Trigger asChild>
            <Button type="button" size="sm" disabled={!draftChanged || pending}>
              Xác nhận thay đổi deadline
            </Button>
          </AlertDialog.Trigger>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
            <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(520px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-xl">
              <AlertDialog.Title className="text-lg font-semibold">Xác nhận deadline Audition</AlertDialog.Title>
              <AlertDialog.Description className="mt-2 space-y-2 text-sm text-slate-600">
                <p>
                  <span className="font-medium text-slate-800">Deadline hiện tại:</span>{" "}
                  {formatDateTimeSeconds(settings.submissionCloseAt)}
                </p>
                <p>
                  <span className="font-medium text-slate-800">Deadline mới (draft):</span>{" "}
                  {draftLocal || "—"}
                </p>
                <p>
                  <span className="font-medium text-slate-800">Phạm vi:</span> toàn bộ đội
                </p>
              </AlertDialog.Description>
              <div className="mt-4">
                <Label htmlFor="global-deadline-reason">Lý do thay đổi *</Label>
                <Input
                  id="global-deadline-reason"
                  value={confirmReason}
                  onChange={(event) => setConfirmReason(event.target.value)}
                  className="mt-1"
                  placeholder="Ví dụ: Gia hạn theo thông báo BTC"
                />
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <AlertDialog.Cancel asChild>
                  <Button type="button" variant="outline">Hủy</Button>
                </AlertDialog.Cancel>
                <Button type="button" onClick={confirmDeadline} disabled={pending}>
                  {pending ? "Đang lưu..." : "Xác nhận"}
                </Button>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>
      </div>

      {auditRows.length > 0 ? (
        <div className="border-t border-slate-200 pt-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">Lịch sử deadline gần đây</p>
          <ul className="mt-2 space-y-2 text-xs text-slate-700">
            {auditRows.map((row) => (
              <li key={row.id} className="rounded-lg border border-slate-200 bg-white px-3 py-2">
                <div className="font-medium">{row.action}</div>
                <div className="text-slate-500">
                  {formatDateTime(row.createdAt)} · {row.actorLabel}
                </div>
                {row.reason ? <div className="mt-1">Lý do: {row.reason}</div> : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
