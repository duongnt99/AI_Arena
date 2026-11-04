"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/form";
import { formatDurationPreview } from "@/server/domain/finals-timer-duration";
import { timerKindLabel } from "@/lib/status-labels";
import type { FinalsTimerKind } from "@/server/domain/finals-timer-duration";
import {
  previewRehearsalDurationSyncAction,
  resetRehearsalTimerKindAction,
  syncRehearsalDurationsAction,
} from "@/server/actions/finals-rehearsal-duration-actions";

const KINDS: FinalsTimerKind[] = ["SPRINT", "PITCH", "VERDICT"];

export function RehearsalDurationSyncPanel({ runId }: { runId: string }) {
  const [pending, startTransition] = useTransition();
  const [previewOpen, setPreviewOpen] = useState(false);
  const [rows, setRows] = useState<
    Array<{ kind: FinalsTimerKind; currentDurationSeconds: number; newDurationSeconds: number }>
  >([]);

  function loadPreview() {
    startTransition(async () => {
      const result = await previewRehearsalDurationSyncAction(runId);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      setRows(result.rows);
      setPreviewOpen(true);
    });
  }

  function confirmSync() {
    startTransition(async () => {
      const result = await syncRehearsalDurationsAction(runId);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Đã đồng bộ thời lượng.");
      setPreviewOpen(false);
    });
  }

  function resetKind(kind: FinalsTimerKind) {
    if (!window.confirm(`Đặt lại thời gian còn lại của ${timerKindLabel(kind)} theo thời lượng chuẩn mới?`)) {
      return;
    }
    startTransition(async () => {
      const result = await resetRehearsalTimerKindAction(runId, kind);
      if (!result.ok) {
        toast.error(result.message);
        return;
      }
      toast.success(result.message ?? "Đã đặt lại đồng hồ.");
    });
  }

  return (
    <Card className="p-4">
      <h2 className="font-semibold">Thời lượng Chung kết (rehearsal)</h2>
      <p className="mt-1 text-sm text-slate-600">
        Rehearsal không tự đồng bộ khi production đổi cài đặt. Dùng nút bên dưới để copy thời lượng từ{" "}
        <span className="font-medium">Cài đặt cuộc thi</span> (production) vào run này.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" variant="outline" disabled={pending} onClick={loadPreview}>
          Đồng bộ thời lượng từ Cài đặt cuộc thi
        </Button>
      </div>
      {previewOpen ? (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm">
          <p className="font-medium text-amber-950">Xác nhận đồng bộ</p>
          <ul className="mt-2 space-y-1">
            {rows.map((row) => (
              <li key={row.kind}>
                <span className="font-medium">{timerKindLabel(row.kind)}:</span>{" "}
                {formatDurationPreview(row.currentDurationSeconds)} →{" "}
                <span className="font-semibold">{formatDurationPreview(row.newDurationSeconds)}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-amber-900/80">
            IDLE: đặt lại còn lại theo thời lượng mới. PAUSED: chỉ cập nhật thời lượng chuẩn. RUNNING: không đổi
            countdown hiện tại.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button type="button" disabled={pending} onClick={confirmSync}>Xác nhận đồng bộ</Button>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setPreviewOpen(false)}>
              Hủy
            </Button>
          </div>
        </div>
      ) : null}
      <div className="mt-4 border-t pt-4">
        <p className="text-xs font-medium text-slate-700">Sau khi đồng bộ — đặt lại còn lại theo chuẩn (theo loại)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {KINDS.map((kind) => (
            <Button key={kind} type="button" size="sm" variant="outline" disabled={pending} onClick={() => resetKind(kind)}>
              Reset {timerKindLabel(kind)}
            </Button>
          ))}
        </div>
      </div>
    </Card>
  );
}
