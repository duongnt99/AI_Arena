import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAnyRole } from "@/lib/auth/guards";
import { GroupRankingManHinhWorkspace } from "@/components/live/group-ranking-man-hinh-workspace";
import { AdminMatchTimers } from "@/components/admin/admin-match-timers";
import { getMatchTimerStates } from "@/server/services/match-service";
import { getGroupRankingMonitorTeams } from "@/server/services/live-screen-admin-service";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { prisma } from "@/lib/db/prisma";

export default async function RehearsalManHinhPage({ params }: { params: Promise<{ runId: string }> }) {
  await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const { runId } = await params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) notFound();

  const currentMatchId = run.competition.settings.currentMatchId;
  const match = await prisma.match.findFirst({
    where: {
      competitionId: run.competitionId,
      format: "GROUP_RANKING",
      ...(currentMatchId ? { id: currentMatchId } : {}),
    },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      format: true,
      presentationParticipantId: true,
      round: { select: { displayName: true } },
    },
  });
  if (!match) notFound();

  const [monitor, timerStates] = await Promise.all([
    getGroupRankingMonitorTeams(match.id),
    getMatchTimerStates(match.id),
  ]);
  const pitchTeams = await prisma.matchParticipant.findMany({
    where: { matchId: match.id, status: "ACTIVE" },
    include: { finalist: true },
    orderBy: { displayOrder: "asc" },
  });

  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href={`/admin/finals-rehearsal/${runId}`} className="underline">← Rehearsal control</Link>
      </p>
      <h1 className="display text-3xl">Màn hình rehearsal · {match.round.displayName}</h1>
      <AdminMatchTimers matchId={match.id} initialTimers={timerStates} canControl />
      <GroupRankingManHinhWorkspace
        matchId={match.id}
        contestSessionId={monitor.contestSessionId}
        teams={monitor.teams}
        presentationParticipantId={match.presentationParticipantId}
        pitchTeams={pitchTeams.map((p) => ({ id: p.id, label: p.finalist.displayName }))}
      />
    </div>
  );
}
