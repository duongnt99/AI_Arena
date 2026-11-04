import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAnyRole } from "@/lib/auth/guards";
import { RehearsalDuelBootstrapPanel } from "@/components/admin/finals-rehearsal/rehearsal-duel-bootstrap-panel";
import { DuelOperatorPanel } from "@/components/live/duel/duel-operator-panel";
import { canEnableDuel } from "@/server/domain/live-duel";
import type { Role } from "@/server/domain/permissions";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { findDuelMatchId, getDuelContext } from "@/server/services/live-duel-service";

export const dynamic = "force-dynamic";

export default async function RehearsalDuelPage({ params }: { params: Promise<{ runId: string }> }) {
  const user = await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const { runId } = await params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) notFound();
  const matchId = await findDuelMatchId(run.competitionId);
  const context = matchId ? await getDuelContext(matchId) : null;
  if (!matchId || !context || !context.isRehearsal) notFound();

  return (
    <div className="space-y-4">
      <div className="rounded-xl border-2 border-amber-500 bg-amber-400 px-4 py-2 text-sm font-bold uppercase tracking-wide text-amber-950">
        REHEARSAL — Live Duel · {run.label}
      </div>
      <p className="text-sm">
        <Link href={`/admin/finals-rehearsal/${runId}`} className="underline">
          ← Control Room
        </Link>
      </p>
      <h1 className="display text-3xl">Live Duel · Top 2 (Rehearsal)</h1>
      <RehearsalDuelBootstrapPanel runId={runId} eligible={context.eligible} />
      <DuelOperatorPanel
        matchId={matchId}
        initialContext={context}
        stageHref={`/stage/rehearsal/${runId}/duel`}
        canEnable={canEnableDuel(user.roles as Role[], true)}
      />
    </div>
  );
}
