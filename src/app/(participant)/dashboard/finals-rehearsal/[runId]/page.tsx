import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import { Badge, Card } from "@/components/ui/form";
import { ParticipantLiveProblemCard } from "@/components/live/participant-live-problem-card";
import { ParticipantLiveSection } from "@/components/live/duel/participant-live-section";
import { SubmissionEvidenceLink } from "@/components/live/submission-evidence-link";
import { getParticipantRehearsalLiveScreenContext } from "@/server/services/live-screen-service";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { userBelongsToRehearsalRun } from "@/lib/rehearsal/access";
import { matchStatusLabel } from "@/lib/status-labels";

export default async function ParticipantRehearsalPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const user = await requireUser();
  const { runId } = await params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) notFound();
  const allowed = await userBelongsToRehearsalRun(user.id, run.competitionId);
  if (!allowed) notFound();

  const context = await getParticipantRehearsalLiveScreenContext(user.id, run.competitionId);

  return (
    <div>
      <p className="text-sm text-amber-800">
        <Link href="/dashboard" className="underline">← Dashboard</Link> · REHEARSAL ONLY
      </p>
      <h1 className="display text-3xl">Finals Rehearsal</h1>
      {!context ? (
        <Card className="mt-6">
          <p className="font-semibold">Chưa có phiên rehearsal được chọn.</p>
          <p className="mt-2 text-sm text-slate-600">BTC cần set current match trong rehearsal competition.</p>
        </Card>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span className="font-medium">{context.matchCode}</span>
            <Badge tone={context.canShare ? "green" : "slate"}>{matchStatusLabel(context.matchStatus)}</Badge>
          </div>
          <p className="mt-2 text-sm text-slate-600">{context.competitorName}</p>
          <ParticipantLiveProblemCard
            matchStatus={context.matchStatus}
            fallbackProblem={context.problem}
            rehearsalRunId={runId}
          />
          <SubmissionEvidenceLink url={context.submissionEvidenceUrl} />
          <ParticipantLiveSection contestSessionId={context.contestSessionId} canShare={context.canShare} />
        </>
      )}
    </div>
  );
}
