import { notFound } from "next/navigation";
import { DuelStageClient } from "@/components/live/duel/duel-stage-client";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { findDuelMatchId } from "@/server/services/live-duel-service";

export const dynamic = "force-dynamic";

/** Rehearsal Live Duel stage output — bound to the rehearsal run's own competition, never production. */
export default async function StageRehearsalDuelPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) notFound();
  const matchId = await findDuelMatchId(run.competitionId);
  if (!matchId) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-2xl">REHEARSAL · chưa có phiên CK-V3.</p>
      </main>
    );
  }
  return <DuelStageClient matchId={matchId} />;
}
