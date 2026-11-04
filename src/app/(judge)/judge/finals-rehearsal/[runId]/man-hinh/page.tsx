import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAnyRole } from "@/lib/auth/guards";
import type { Role } from "@/server/domain/permissions";
import { checkLiveScreenMonitorAccess } from "@/server/domain/live-screen-monitor-access";
import { JudgeMonitorAccessNotice } from "@/components/live/judge-monitor-access-notice";
import { GroupRankingManHinhWorkspace } from "@/components/live/group-ranking-man-hinh-workspace";
import { getGroupRankingMonitorTeams } from "@/server/services/live-screen-admin-service";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { prisma } from "@/lib/db/prisma";

export default async function JudgeRehearsalMonitorPage({ params }: { params: Promise<{ runId: string }> }) {
  const user = await requireAnyRole(["JUDGE", "ADMIN", "SUPER_ADMIN"]);
  const { runId } = await params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) notFound();

  const currentMatchId = run.competition.settings.currentMatchId;
  if (!currentMatchId) {
    return (
      <JudgeMonitorAccessNotice
        title="Chưa có phiên chấm hiện tại"
        message="Rehearsal chưa được gán phiên chấm (current match). Vui lòng quay lại cổng giám khảo khi ban tổ chức bật vòng hiện tại."
        backHref={`/judge/finals-rehearsal/${runId}`}
        backLabel="← Rehearsal"
      />
    );
  }

  const match = await prisma.match.findFirst({
    where: {
      id: currentMatchId,
      competitionId: run.competitionId,
      format: "GROUP_RANKING",
    },
    select: {
      id: true,
      code: true,
      format: true,
      presentationParticipantId: true,
      round: { select: { displayName: true } },
    },
  });
  if (!match) {
    return (
      <JudgeMonitorAccessNotice
        title="Không tìm thấy phiên chấm hiện tại"
        message="Phiên chấm được gán cho rehearsal không tồn tại hoặc không phải vòng chấm nhóm. Liên hệ ban tổ chức nếu bạn vừa đổi vòng."
        backHref={`/judge/finals-rehearsal/${runId}`}
        backLabel="← Rehearsal"
      />
    );
  }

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
          message="Bạn chưa được phân công chấm vòng hiện tại. Phân công giám khảo chỉ áp dụng cho phiên đang diễn ra — không chuyển sang vòng CK-V2/V3 nếu bạn chỉ được gán CK-V1."
          backHref={`/judge/finals-rehearsal/${runId}`}
          backLabel="← Rehearsal"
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
        <Link href={`/judge/finals-rehearsal/${runId}`} className="underline">← Rehearsal</Link>
        {" · "}
        <Link href="/judge" className="underline">Giám khảo</Link>
      </p>
      <h1 className="display text-3xl">Theo dõi màn hình rehearsal · {match.round.displayName}</h1>
      <GroupRankingManHinhWorkspace
        matchId={match.id}
        contestSessionId={monitor.contestSessionId}
        teams={monitor.teams}
        presentationParticipantId={match.presentationParticipantId}
        pitchTeams={pitchTeams.map((p) => ({ id: p.id, label: p.finalist.displayName }))}
        readOnlyMonitor
        rehearsalRunId={runId}
      />
    </div>
  );
}
