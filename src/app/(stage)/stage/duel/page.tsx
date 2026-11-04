import { DuelStageClient } from "@/components/live/duel/duel-stage-client";
import { getProductionCompetition } from "@/server/services/competition-service";
import { findDuelMatchId } from "@/server/services/live-duel-service";

export const dynamic = "force-dynamic";

/** Production Live Duel stage output (CK-V3 of the production competition only). */
export default async function StageDuelPage() {
  const competition = await getProductionCompetition();
  const matchId = competition ? await findDuelMatchId(competition.id) : null;
  if (!matchId) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black text-white">
        <p className="text-2xl">Chưa có phiên Chung kết tổng (CK-V3).</p>
      </main>
    );
  }
  return <DuelStageClient matchId={matchId} />;
}
