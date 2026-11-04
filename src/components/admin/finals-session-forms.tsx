"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/form";
import { FIELD_LIMITS } from "@/config/field-limits";
import {
  assignGroupSessionJudgesAction,
  controlSessionTimerAction,
  finalizeGroupSessionAction,
  initializeGroupRankingFinalsAction,
  lockGroupSessionAction,
  openGroupSessionAction,
  publishGroupSessionAction,
  reopenGroupSessionFinalizationAction,
  recordGroupSessionVerdictAction,
  setGroupSessionPhaseAction,
  startGroupSessionJudgingAction,
  type FinalsAdminState,
} from "@/server/actions/finals-admin-actions";

const idle: FinalsAdminState = { ok: true, message: "" };

function StatusLine({ state }: { state: FinalsAdminState }) {
  if (!state.message) return null;
  return (
    <p className={state.ok ? "text-sm text-emerald-700" : "text-sm text-red-700"} role="status">
      {state.message}
    </p>
  );
}

export function InitializeGroupRankingForm() {
  const [state, action, pending] = useActionState(initializeGroupRankingFinalsAction, idle);
  return (
    <form action={action} className="space-y-3">
      <p className="text-sm text-slate-600">
        Tạo 3 session (8→4, 4→2, 2→1) và khóa rubric FINAL hiện tại cho toàn bộ vòng CK.
      </p>
      <Label htmlFor="init-reason">Lý do</Label>
      <Input id="init-reason" name="reason" required maxLength={FIELD_LIMITS.AUDIT_REASON} defaultValue="Khởi tạo vòng chung kết xếp hạng" />
      <Button type="submit" disabled={pending}>{pending ? "Đang khởi tạo…" : "Initialize finals"}</Button>
      <StatusLine state={state} />
    </form>
  );
}

export function AssignSessionJudgesForm({
  matchId,
  judges,
}: {
  matchId: string;
  judges: Array<{ id: string; label: string }>;
}) {
  const [state, action, pending] = useActionState(assignGroupSessionJudgesAction, idle);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="matchId" value={matchId} />
      <p className="text-xs font-medium text-slate-600">Gán BGK</p>
      <div className="flex flex-wrap gap-2">
        {judges.map((judge) => (
          <label key={judge.id} className="flex items-center gap-1 text-sm">
            <input type="checkbox" name="judgeIds" value={judge.id} />
            {judge.label}
          </label>
        ))}
      </div>
      <Input name="reason" required placeholder="Lý do gán BGK" maxLength={FIELD_LIMITS.AUDIT_REASON} />
      <Button type="submit" size="sm" variant="outline" disabled={pending || judges.length === 0}>
        Gán BGK
      </Button>
      <StatusLine state={state} />
    </form>
  );
}

export function OpenSessionForm({ matchId }: { matchId: string }) {
  const [state, action, pending] = useActionState(openGroupSessionAction, idle);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="status" value="READY" />
      <Input name="reason" required placeholder="Lý do mở vòng" maxLength={FIELD_LIMITS.AUDIT_REASON} className="h-9" />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>Open round</Button>
      <StatusLine state={state} />
    </form>
  );
}

export function StartJudgingForm({
  matchId,
  disabled,
  disabledReason,
}: {
  matchId: string;
  disabled?: boolean;
  disabledReason?: string | null;
}) {
  const [state, action, pending] = useActionState(startGroupSessionJudgingAction, idle);
  const blocked = Boolean(disabled || disabledReason);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="matchId" value={matchId} />
      <Input name="reason" required placeholder="Lý do" maxLength={FIELD_LIMITS.AUDIT_REASON} className="h-9" />
      <Button type="submit" size="sm" disabled={pending || blocked}>Start judging</Button>
      {disabledReason ? (
        <p className="text-xs text-amber-700" role="status">{disabledReason}</p>
      ) : null}
      <StatusLine state={state} />
    </form>
  );
}

export function LockSessionForm({ matchId }: { matchId: string }) {
  const [state, action, pending] = useActionState(lockGroupSessionAction, idle);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="matchId" value={matchId} />
      <Input name="reason" required placeholder="Lý do" maxLength={FIELD_LIMITS.AUDIT_REASON} className="h-9" />
      <Button type="submit" size="sm" disabled={pending}>Lock round</Button>
      <StatusLine state={state} />
    </form>
  );
}

export function FinalizeSessionForm({
  matchId,
  version,
  disabled,
}: {
  matchId: string;
  version: number;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(finalizeGroupSessionAction, idle);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="expectedVersion" value={version} />
      <Input name="reason" required placeholder="Lý do chốt kết quả" maxLength={FIELD_LIMITS.AUDIT_REASON} className="h-9" />
      <Button type="submit" size="sm" disabled={pending || disabled}>
        Finalize result
      </Button>
      <StatusLine state={state} />
    </form>
  );
}

export function ReopenSessionFinalizationForm({ matchId, version }: { matchId: string; version: number }) {
  const [state, action, pending] = useActionState(reopenGroupSessionFinalizationAction, idle);
  return (
    <form action={action} className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/80 p-3">
      <p className="text-xs font-medium text-amber-950">Mở lại kết quả / Reopen Finalization (trước PUBLISHED)</p>
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="expectedVersion" value={version} />
      <Input
        name="confirmation"
        required
        placeholder='Gõ "REOPEN FINALIZATION" để xác nhận'
        className="h-9 font-mono text-xs"
      />
      <Input name="reason" required placeholder="Lý do mở lại" maxLength={FIELD_LIMITS.AUDIT_REASON} className="h-9" />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        Mở lại kết quả
      </Button>
      <StatusLine state={state} />
    </form>
  );
}

export function PublishSessionForm({ matchId, version }: { matchId: string; version: number }) {
  const [state, action, pending] = useActionState(publishGroupSessionAction, idle);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="expectedVersion" value={version} />
      <Input name="reason" required placeholder="Lý do công bố" maxLength={FIELD_LIMITS.AUDIT_REASON} className="h-9" />
      <Button type="submit" size="sm" variant="accent" disabled={pending}>Publish Results</Button>
      <StatusLine state={state} />
    </form>
  );
}

export function SetSessionPhaseForm({
  matchId,
  status,
  label,
  disabled,
}: {
  matchId: string;
  status: "SPRINT" | "PITCH";
  label: string;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(setGroupSessionPhaseAction, idle);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="status" value={status} />
      <Input name="reason" required placeholder="Lý do" maxLength={FIELD_LIMITS.AUDIT_REASON} className="h-9" />
      <Button type="submit" size="sm" variant="outline" disabled={pending || disabled}>{label}</Button>
      <StatusLine state={state} />
    </form>
  );
}

export function SessionTimerForm({ matchId, kind }: { matchId: string; kind: "SPRINT" | "PITCH" | "VERDICT" }) {
  const [state, action, pending] = useActionState(controlSessionTimerAction, idle);
  return (
    <form action={action} className="inline-flex flex-wrap items-center gap-1">
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="kind" value={kind} />
      <Button type="submit" name="timerAction" value="start" size="sm" variant="outline" disabled={pending}>
        {kind} start
      </Button>
      <Button type="submit" name="timerAction" value="pause" size="sm" variant="outline" disabled={pending}>
        pause
      </Button>
      <Button type="submit" name="timerAction" value="resume" size="sm" variant="outline" disabled={pending}>
        resume
      </Button>
      <StatusLine state={state} />
    </form>
  );
}

export function ManualVerdictForm({
  matchId,
  version,
  qualificationCount,
  automaticQualified,
  tieGroupCandidates,
  remainingSlots,
}: {
  matchId: string;
  version: number;
  qualificationCount: number;
  automaticQualified: Array<{ id: string; label: string }>;
  tieGroupCandidates: Array<{ id: string; label: string }>;
  remainingSlots: number;
}) {
  const [state, action, pending] = useActionState(recordGroupSessionVerdictAction, idle);
  return (
    <form action={action} className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
      <p className="text-sm font-semibold text-amber-900">
        NEEDS_VERDICT — chọn {remainingSlots} đội trong nhóm hòa (tổng {qualificationCount} suất đi tiếp)
      </p>
      <p className="text-xs text-amber-900">
        BGK hội ý và thống nhất đội được chọn. Các tiêu chí chi tiết chỉ mang tính tham khảo, không tự động
        phá hòa.
      </p>
      <input type="hidden" name="matchId" value={matchId} />
      <input type="hidden" name="expectedVersion" value={version} />
      {automaticQualified.length > 0 ? (
        <div className="text-sm">
          <p className="font-medium">Đã chắc chắn đi tiếp (không chọn lại):</p>
          <ul className="mt-1 list-disc pl-5">
            {automaticQualified.map((finalist) => (
              <li key={finalist.id}>
                {finalist.label}
                <input type="hidden" name="qualifiedFinalistIds" value={finalist.id} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="space-y-1">
        <p className="text-sm font-medium">Chọn {remainingSlots} đội trong nhóm hòa:</p>
        {tieGroupCandidates.map((finalist) => (
          <label key={finalist.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="qualifiedFinalistIds" value={finalist.id} />
            {finalist.label}
          </label>
        ))}
      </div>
      <Input name="reason" required placeholder="Lý do / biên bản hội ý BGK" maxLength={FIELD_LIMITS.AUDIT_REASON} />
      <Button type="submit" size="sm" disabled={pending}>Lưu quyết định</Button>
      <StatusLine state={state} />
    </form>
  );
}
