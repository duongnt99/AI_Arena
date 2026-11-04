"use client";

import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import { APP_TIMEZONE, formatDateTimeSeconds } from "@/lib/dates";
import {
  grantSubmissionDeadlineOverrideAction,
  revokeSubmissionDeadlineOverrideAction,
} from "@/server/actions/admin-submission-deadline-actions";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";

export function SubmissionDeadlineOverridePanel({
  submissionId,
  globalCloseAtIso,
  overrideCloseAtIso,
}: {
  submissionId: string;
  globalCloseAtIso: string | null;
  overrideCloseAtIso: string | null;
}) {
  const [grantOpen, setGrantOpen] = useState(false);
  const [revokeOpen, setRevokeOpen] = useState(false);
  const [mode, setMode] = useState<"hours6" | "hours12" | "days1" | "days2" | "custom">("days1");
  const [customLocal, setCustomLocal] = useState("");
  const [reason, setReason] = useState("");
  const [revokeReason, setRevokeReason] = useState("");
  const [pending, startTransition] = useTransition();

  function grant() {
    const trimmed = reason.trim();
    if (trimmed.length < 3) {
      toast.error("Nhập lý do (ít nhất 3 ký tự).");
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.set("submissionId", submissionId);
      formData.set("reason", trimmed);
      formData.set("mode", mode);
      if (mode === "custom") {
        formData.set("newDeadlineLocal", customLocal);
      }
      const result = await grantSubmissionDeadlineOverrideAction(formData);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      setGrantOpen(false);
      setReason("");
    });
  }

  function revoke() {
    const trimmed = revokeReason.trim();
    if (trimmed.length < 3) {
      toast.error("Nhập lý do (ít nhất 3 ký tự).");
      return;
    }
    startTransition(async () => {
      const formData = new FormData();
      formData.set("submissionId", submissionId);
      formData.set("reason", trimmed);
      const result = await revokeSubmissionDeadlineOverrideAction(formData);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message);
      setRevokeOpen(false);
      setRevokeReason("");
    });
  }

  return (
    <div className="space-y-3 text-sm">
      <p>
        <span className="text-slate-500">Deadline chung:</span>{" "}
        <span className="font-medium">{formatDateTimeSeconds(globalCloseAtIso)}</span>
        <span className="text-xs text-slate-500"> ({APP_TIMEZONE})</span>
      </p>
      <p>
        <span className="text-slate-500">Gia hạn riêng:</span>{" "}
        {overrideCloseAtIso ? (
          <span className="font-medium text-emerald-800">{formatDateTimeSeconds(overrideCloseAtIso)}</span>
        ) : (
          <span className="text-slate-700">Không có</span>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        <AlertDialog.Root open={grantOpen} onOpenChange={setGrantOpen}>
          <AlertDialog.Trigger asChild>
            <Button type="button" size="sm">Gia hạn bài nộp</Button>
          </AlertDialog.Trigger>
          <AlertDialog.Portal>
            <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
            <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[90vh] w-[min(520px,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
              <AlertDialog.Title className="text-lg font-semibold">Gia hạn nộp Audition</AlertDialog.Title>
              <div className="mt-4 space-y-2">
                {(
                  [
                    ["hours6", "+6 giờ"],
                    ["hours12", "+12 giờ"],
                    ["days1", "+1 ngày"],
                    ["days2", "+2 ngày"],
                    ["custom", "Chọn ngày giờ cụ thể"],
                  ] as const
                ).map(([value, label]) => (
                  <label key={value} className="flex items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name="override-mode"
                      checked={mode === value}
                      onChange={() => setMode(value)}
                    />
                    {label}
                  </label>
                ))}
              </div>
              {mode === "custom" ? (
                <div className="mt-3">
                  <Label htmlFor="override-custom">Thời hạn mới</Label>
                  <Input
                    id="override-custom"
                    type="datetime-local"
                    step={1}
                    value={customLocal}
                    onChange={(event) => setCustomLocal(event.target.value)}
                    className="mt-1"
                  />
                </div>
              ) : null}
              <div className="mt-4">
                <Label htmlFor="override-reason">Lý do *</Label>
                <Input
                  id="override-reason"
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  className="mt-1"
                />
              </div>
              <div className="mt-6 flex justify-end gap-2">
                <AlertDialog.Cancel asChild>
                  <Button type="button" variant="outline">Hủy</Button>
                </AlertDialog.Cancel>
                <Button type="button" onClick={grant} disabled={pending}>
                  {pending ? "Đang lưu..." : "Xác nhận gia hạn"}
                </Button>
              </div>
            </AlertDialog.Content>
          </AlertDialog.Portal>
        </AlertDialog.Root>

        {overrideCloseAtIso ? (
          <AlertDialog.Root open={revokeOpen} onOpenChange={setRevokeOpen}>
            <AlertDialog.Trigger asChild>
              <Button type="button" size="sm" variant="outline">Hủy gia hạn riêng</Button>
            </AlertDialog.Trigger>
            <AlertDialog.Portal>
              <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
              <AlertDialog.Content className="fixed left-1/2 top-1/2 z-50 w-[min(480px,92vw)] -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 shadow-xl">
                <AlertDialog.Title className="text-lg font-semibold">Hủy gia hạn riêng</AlertDialog.Title>
                <p className="mt-2 text-sm text-slate-600">
                  Đội sẽ quay về deadline chung: {formatDateTimeSeconds(globalCloseAtIso)}
                </p>
                <div className="mt-4">
                  <Label htmlFor="revoke-reason">Lý do *</Label>
                  <Input
                    id="revoke-reason"
                    value={revokeReason}
                    onChange={(event) => setRevokeReason(event.target.value)}
                    className="mt-1"
                  />
                </div>
                <div className="mt-6 flex justify-end gap-2">
                  <AlertDialog.Cancel asChild>
                    <Button type="button" variant="outline">Hủy</Button>
                  </AlertDialog.Cancel>
                  <Button type="button" onClick={revoke} disabled={pending}>
                    {pending ? "Đang xử lý..." : "Xác nhận hủy gia hạn"}
                  </Button>
                </div>
              </AlertDialog.Content>
            </AlertDialog.Portal>
          </AlertDialog.Root>
        ) : null}
      </div>
    </div>
  );
}
