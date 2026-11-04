import Link from "next/link";
import type { Match, MatchParticipant, TimerSession } from "@prisma/client";
import { Badge, Card } from "@/components/ui/form";
import { matchSessionResultStatusLabel, matchStatusLabel } from "@/lib/status-labels";
import {
  deriveOperationalPhase,
  deriveResultPhase,
  canFinalizeSessionResult,
  canPublishSessionResult,
  canReopenSessionFinalization,
  type OperationalPhase,
  type ResultPhase,
} from "@/server/domain/finals-session-ops";
import { startGroupSessionJudgingDisabledReason } from "@/server/domain/group-ranking-judge-guards";
import { getMatchTimerStates } from "@/server/services/match-service";
import { LivePresentationControls } from "@/components/admin/live-presentation-controls";
import { AdminMatchTimers } from "@/components/admin/admin-match-timers";
import {
  AssignSessionJudgesForm,
  FinalizeSessionForm,
  ManualVerdictForm,
  OpenSessionForm,
  PublishSessionForm,
  ReopenSessionFinalizationForm,
  SessionTimerForm,
  SetSessionPhaseForm,
  StartJudgingForm,
} from "@/components/admin/finals-session-forms";
import { SessionRoundChallengeForm } from "@/components/admin/match-admin-forms";
import type { AggregateCutoffTieState } from "@/server/domain/final-session-ranking";

const OP_STEPS: OperationalPhase[] = ["READY", "SPRINT", "PITCH", "JUDGING"];

const RESULT_STEPS: Array<{ id: ResultPhase; label: string }> = [
  { id: "OPEN", label: "OPEN" },
  { id: "NEEDS_VERDICT", label: "NEEDS_VERDICT" },
  { id: "FINALIZED", label: "FINALIZED" },
  { id: "PUBLISHED", label: "PUBLISHED" },
];

const HELP: Record<string, string> = {
  open: "Đặt session làm current match và chuyển READY — bắt đầu vòng đấu.",
  judging: "Mở trạng thái SCORING cho BGK nộp điểm (sau PITCH).",
  finalize: "Chốt thứ hạng nội bộ (FINALIZED) — chưa công bố công khai.",
  publish: "Công bố Top N / loại đội — chỉ khi đã FINALIZED.",
};

function Stepper<T extends string>({
  steps,
  current,
  labels,
}: {
  steps: T[];
  current: T;
  labels?: Record<T, string>;
}) {
  const idx = steps.indexOf(current);
  return (
    <ol className="flex flex-wrap gap-2 text-xs">
      {steps.map((step, i) => (
        <li
          key={step}
          className={`rounded-full px-2 py-1 font-medium ${
            i === idx ? "bg-blue-600 text-white" : i < idx ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"
          }`}
        >
          {labels?.[step] ?? step}
        </li>
      ))}
    </ol>
  );
}

export async function GroupRankingSessionOps({
  session,
  judges,
  judgesSubmitted,
  judgesAssigned,
  judgesConfiguredMin,
  judgesRequired,
  judgingComplete,
  manHinhHref,
  sessionDetailHref,
  challenges = [],
  nextSessionId,
  nextSessionLabel,
  canManageBracket = true,
  cutoffTie = null,
  verdictTeamLabels = {},
}: {
  session: Match & {
    round: { displayName: string };
    challenge?: { id: string; title: string } | null;
    participants: Array<MatchParticipant & { finalist: { displayName: string } }>;
    timers: TimerSession[];
    presentationParticipantId: string | null;
  };
  judges: Array<{ id: string; label: string }>;
  judgesSubmitted: number;
  judgesAssigned: number;
  judgesConfiguredMin: number;
  judgesRequired: number;
  judgingComplete: boolean;
  manHinhHref: string;
  sessionDetailHref?: string;
  challenges?: Array<{ id: string; title: string }>;
  nextSessionId?: string | null;
  nextSessionLabel?: string | null;
  canManageBracket?: boolean;
  cutoffTie?: AggregateCutoffTieState | null;
  verdictTeamLabels?: Record<string, string>;
}) {
  const timerStates = await getMatchTimerStates(session.id);
  const opPhase = deriveOperationalPhase(session.status);
  const resultPhase = deriveResultPhase(session.resultStatus);
  const pitchTeams = session.participants.filter((p) => p.status === "ACTIVE");
  const presentationName =
    session.participants.find((p) => p.id === session.presentationParticipantId)?.finalist.displayName ??
    "Chưa chọn";

  const canPublish = canPublishSessionResult(session.resultStatus);
  const canFinalize = canFinalizeSessionResult({ resultStatus: session.resultStatus, judgingComplete });
  const canReopen = canReopenSessionFinalization(session.resultStatus);
  const startJudgingBlockedReason = startGroupSessionJudgingDisabledReason({
    persistedAssignmentCount: judgesAssigned,
    configuredMinimum: judgesConfiguredMin,
  });

  return (
    <Card className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{session.round.displayName}</h2>
          <p className="text-sm text-slate-600">{session.code} · qualify {session.qualificationCount ?? 0}</p>
          <p className="mt-1 flex flex-wrap gap-2">
            <Badge>{matchStatusLabel(session.status)}</Badge>
            <Badge tone="blue">{matchSessionResultStatusLabel(session.resultStatus)}</Badge>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          <Link href={manHinhHref} className="underline">Màn hình</Link>
          {sessionDetailHref ? (
            <Link href={sessionDetailHref} className="underline">Chi tiết session</Link>
          ) : (
            <Link href={`/admin/bracket/${session.id}`} className="underline">Chi tiết session</Link>
          )}
        </div>
      </div>

      <SessionRoundChallengeForm
        matchId={session.id}
        challenges={challenges}
        assignedChallengeId={session.challengeId}
        problemTitle={session.problemTitle}
        problemPrompt={session.problemPrompt}
        canManage={canManageBracket}
      />

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase text-slate-500">Operational phase</p>
        <Stepper
          steps={OP_STEPS}
          current={opPhase === "LOCKED" || opPhase === "OTHER" ? "JUDGING" : opPhase}
        />
      </div>
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase text-slate-500">Result state</p>
        <Stepper
          steps={RESULT_STEPS.map((s) => s.id)}
          current={resultPhase}
          labels={Object.fromEntries(RESULT_STEPS.map((s) => [s.id, s.label])) as Record<ResultPhase, string>}
        />
      </div>

      {resultPhase === "PUBLISHED" ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <p className="font-semibold">PUBLISHED</p>
          <p className="mt-1">Kết quả đã công bố. Đội đi tiếp đã populate session kế (nếu có).</p>
          {nextSessionId ? (
            <p className="mt-2">
              <Link href={`/admin/bracket/${nextSessionId}`} className="font-medium underline">
                → {nextSessionLabel ?? "Vòng kế"}
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl bg-slate-50 p-3 text-sm">
          <p className="font-medium">BGK đã nộp</p>
          <p>{judgesSubmitted}/{judgesAssigned}</p>
          <p className="text-xs text-slate-500">Số BGK cấu hình tối thiểu: {judgesConfiguredMin}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 text-sm">
          <p className="font-medium">Pitch hiện tại</p>
          <p className="truncate">{presentationName}</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3 text-sm">
          <p className="font-medium">Timers</p>
          <p className="text-xs text-slate-600">
            {session.timers.map((t) => `${t.kind}:${t.status}`).join(" · ") || "—"}
          </p>
        </div>
      </div>

      <LivePresentationControls
        matchId={session.id}
        presentationParticipantId={session.presentationParticipantId}
        teams={pitchTeams.map((p) => ({ id: p.id, label: p.finalist.displayName }))}
      />

      <AdminMatchTimers matchId={session.id} initialTimers={timerStates} canControl />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-3">
          {canManageBracket ? (
            <>
              <p className="text-sm font-semibold">Vận hành vòng</p>
              <p className="text-xs text-slate-500" title={HELP.open}>{HELP.open}</p>
              <OpenSessionForm matchId={session.id} />
              <SetSessionPhaseForm matchId={session.id} status="SPRINT" label="Enter SPRINT" disabled={session.status === "SPRINT"} />
            </>
          ) : (
            <p className="text-sm font-semibold">Vận hành kỹ thuật</p>
          )}
          <div className="space-y-1">
            <p className="text-xs font-medium">SPRINT timer</p>
            <SessionTimerForm matchId={session.id} kind="SPRINT" />
          </div>
          {canManageBracket ? (
            <SetSessionPhaseForm matchId={session.id} status="PITCH" label="Enter PITCH" disabled={session.status === "PITCH"} />
          ) : null}
          <div className="space-y-1">
            <p className="text-xs font-medium">PITCH timer (Start reset duration — dùng Pause/Resume để không reset)</p>
            <SessionTimerForm matchId={session.id} kind="PITCH" />
          </div>
        </div>
        {canManageBracket ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold">Chấm &amp; kết quả</p>
            <AssignSessionJudgesForm matchId={session.id} judges={judges} />
            <p className="text-xs text-slate-500" title={HELP.judging}>{HELP.judging}</p>
            <StartJudgingForm
              matchId={session.id}
              disabled={Boolean(startJudgingBlockedReason)}
              disabledReason={startJudgingBlockedReason}
            />
            <p className="text-xs text-slate-500" title={HELP.finalize}>{HELP.finalize}</p>
            <FinalizeSessionForm matchId={session.id} version={session.version} disabled={!canFinalize} />
            {canReopen ? (
              <ReopenSessionFinalizationForm matchId={session.id} version={session.version} />
            ) : null}
            {session.resultStatus === "NEEDS_VERDICT" && cutoffTie?.needsVerdict ? (
              <ManualVerdictForm
                matchId={session.id}
                version={session.version}
                qualificationCount={session.qualificationCount ?? 0}
                remainingSlots={cutoffTie.remainingSlots}
                automaticQualified={cutoffTie.automaticQualifiedFinalistIds.map((id) => ({
                  id,
                  label: verdictTeamLabels[id] ?? pitchTeams.find((p) => p.finalistId === id)?.finalist.displayName ?? id,
                }))}
                tieGroupCandidates={cutoffTie.tieGroupFinalistIds.map((id) => ({
                  id,
                  label: verdictTeamLabels[id] ?? pitchTeams.find((p) => p.finalistId === id)?.finalist.displayName ?? id,
                }))}
              />
            ) : null}
            <p className="text-xs text-slate-500" title={HELP.publish}>{HELP.publish}</p>
            {canPublish ? (
              <PublishSessionForm matchId={session.id} version={session.version} />
            ) : (
              <p className="text-xs text-slate-400">Publish Results — chỉ khi FINALIZED</p>
            )}
            {!canFinalize && resultPhase === "OPEN" ? (
              <p className="text-xs text-amber-700">
                Finalize — cần BGK nộp đủ ({judgesSubmitted}/{judgesAssigned})
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  );
}
