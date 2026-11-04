import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAnyRole } from "@/lib/auth/guards";
import type { Role } from "@/server/domain/permissions";
import { checkLiveScreenMonitorAccess } from "@/server/domain/live-screen-monitor-access";
import { JudgeMonitorAccessNotice } from "@/components/live/judge-monitor-access-notice";
import { GroupRankingManHinhWorkspace } from "@/components/live/group-ranking-man-hinh-workspace";
import { getGroupRankingMonitorTeams } from "@/server/services/live-screen-admin-service";
import { prisma } from "@/lib/db/prisma";

export default async function JudgeMatchMonitorPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyRole(["JUDGE", "ADMIN", "SUPER_ADMIN"]);
  const { id } = await params;
  const match = await prisma.match.findUnique({
    where: { id },
    select: {
      id: true,
      format: true,
      code: true,
      presentationParticipantId: true,
      round: { select: { displayName: true } },
    },
  });
  if (!match || match.format !== "GROUP_RANKING") notFound();

  const access = await checkLiveScreenMonitorAccess({
    userId: user.id,
    roles: user.roles as Role[],
    contestSessionId: match.id,
  });
  if (!access.allowed) {
    if (access.reason === "not_assigned") {
      return (
        <JudgeMonitorAccessNotice
          title="Chưa được phân công"
          message="Bạn chưa được phân công chấm vòng hiện tại."
          backHref={`/judge/matches/${match.id}`}
          backLabel="← Phiên chấm"
        />
      );
    }
    notFound();
  }

  const monitor = await getGroupRankingMonitorTeams(match.id);
  const pitchTeams = await prisma.matchParticipant.findMany({
    where: { matchId: match.id, status: "ACTIVE" },
    include: { finalist: true },
    orderBy: { displayOrder: "asc" },
  });

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <p className="text-sm">
        <Link href={`/judge/matches/${match.id}`} className="underline">← Phiên chấm</Link>
        {" · "}
        <Link href="/judge" className="underline">Giám khảo</Link>
      </p>
      <h1 className="display text-3xl">Theo dõi màn hình · {match.round.displayName}</h1>
      <GroupRankingManHinhWorkspace
        matchId={match.id}
        contestSessionId={monitor.contestSessionId}
        teams={monitor.teams}
        presentationParticipantId={match.presentationParticipantId}
        pitchTeams={pitchTeams.map((p) => ({ id: p.id, label: p.finalist.displayName }))}
        readOnlyMonitor
      />
    </div>
  );
}
