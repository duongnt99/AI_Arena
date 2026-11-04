import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { requireAnyRole } from "@/lib/auth/guards";
import { GroupRankingManHinhWorkspace } from "@/components/live/group-ranking-man-hinh-workspace";
import { AdminMatchTimers } from "@/components/admin/admin-match-timers";
import { getMatchTimerStates } from "@/server/services/match-service";
import { getGroupRankingMonitorTeams } from "@/server/services/live-screen-admin-service";

export default async function GroupRankingLiveMonitorPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const { id } = await params;
  const match = await prisma.match.findUnique({
    where: { id },
    select: {
      id: true,
      code: true,
      format: true,
      presentationParticipantId: true,
      round: { select: { displayName: true } },
    },
  });
  if (!match || match.format !== "GROUP_RANKING") notFound();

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
        <Link href={`/admin/bracket/${match.id}`} className="underline">← Phiên {match.code}</Link>
        {" · "}
        <Link href="/admin/bracket" className="underline">Control room</Link>
      </p>
      <h1 className="display text-3xl">Màn hình trực tiếp · {match.round.displayName}</h1>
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
