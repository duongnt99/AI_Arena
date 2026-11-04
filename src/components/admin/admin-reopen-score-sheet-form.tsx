"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import type { ScoreReopenActionState } from "@/server/actions/score-reopen-actions";

const scoreReopenActionIdle: ScoreReopenActionState = { ok: true, message: "" };

export function AdminReopenScoreSheetForm({
  idPrefix,
  hidden,
  action,
  summary,
  disabled,
  disabledReason,
}: {
  idPrefix: string;
  hidden: Record<string, string>;
  action: (prev: ScoreReopenActionState, formData: FormData) => Promise<ScoreReopenActionState>;
  summary: string;
  disabled?: boolean;
  disabledReason?: string | null;
}) {
  const [state, formAction, pending] = useActionState(action, scoreReopenActionIdle);

  if (disabled) {
    return disabledReason ? <p className="text-xs text-slate-500">{disabledReason}</p> : null;
  }

  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer font-medium text-amber-800">Mở lại phiếu chấm</summary>
      <form action={formAction} className="mt-2 space-y-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3">
        <p className="text-slate-700">{summary}</p>
        {Object.entries(hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <div>
          <Label htmlFor={`${idPrefix}-reason`}>Lý do mở lại (bắt buộc)</Label>
          <Input
            id={`${idPrefix}-reason`}
            name="reason"
            required
            minLength={3}
            placeholder="Mô tả lý do audit"
            className="mt-1"
          />
        </div>
        <div>
          <Label htmlFor={`${idPrefix}-confirm`}>Gõ MO_LAI để xác nhận</Label>
          <Input
            id={`${idPrefix}-confirm`}
            name="confirm"
            required
            placeholder="MO_LAI"
            className="mt-1"
            autoComplete="off"
          />
        </div>
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? "Đang mở lại…" : "Xác nhận mở lại phiếu"}
        </Button>
        {state.message ? (
          <p className={state.ok ? "text-emerald-700" : "text-red-700"} role="status">
            {state.message}
          </p>
        ) : null}
      </form>
    </details>
  );
}
