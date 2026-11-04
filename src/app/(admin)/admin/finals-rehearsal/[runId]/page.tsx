import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { requireAnyRole } from "@/lib/auth/guards";
import { canManageGroupRankingBracket } from "@/server/domain/finals-control-room-access";
import type { Role } from "@/server/domain/permissions";
import { FinalsControlRoom } from "@/components/admin/finals-control-room";
import { RehearsalCleanupPanel } from "@/components/admin/finals-rehearsal/rehearsal-run-panel";
import { RehearsalDurationSyncPanel } from "@/components/admin/finals-rehearsal/rehearsal-duration-sync-panel";
import { getFinalsControlRoomData } from "@/server/services/final-session-admin-service";
import { FinalsControlNavigation } from "@/components/admin/finals-control-navigation";
import { RehearsalVenueLaunch } from "@/components/admin/rehearsal-venue-launch";
import { resolveCurrentGroupRankingMatchId } from "@/server/services/finals-navigation-service";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { prisma } from "@/lib/db/prisma";

export default async function FinalsRehearsalRunPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const session = await auth();
  const roles = (session?.user?.roles ?? []) as Role[];
  const canManageBracket = canManageGroupRankingBracket(roles);
  const { runId } = await params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) notFound();

  const controlRoom = await getFinalsControlRoomData(run.competitionId);
  const sessionNav = await resolveCurrentGroupRankingMatchId(run.competitionId);
  const judges = await prisma.user.findMany({
    where: { id: { in: run.manifest.userIds }, roleAssignments: { some: { role: "JUDGE" } } },
    select: { id: true, email: true, name: true },
  });
  const judgeOptions = judges.map((j) => ({
    id: j.id,
    label: j.name ? `${j.name} — ${j.email}` : j.email,
  }));

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm">
          <Link href="/admin/finals-rehearsal" className="underline">← Rehearsal runs</Link>
        </p>
        <h1 className="display text-3xl">{run.label}</h1>
        <p className="mt-1 text-sm text-slate-600">Competition rehearsal: {run.competitionId}</p>
      </div>
      <FinalsControlNavigation
        mode="rehearsal"
        runId={runId}
        roles={roles}
        currentMatchId={sessionNav.matchId}
        currentMatchCode={sessionNav.matchCode}
      />
      <RehearsalVenueLaunch runId={runId} currentMatchCode={sessionNav.matchCode} />
      {controlRoom ? (
        <FinalsControlRoom
          data={controlRoom}
          judges={judgeOptions}
          manHinhHref={`/admin/finals-rehearsal/${runId}/man-hinh`}
          sessionDetailHrefPrefix={`/admin/bracket`}
          canManageBracket={canManageBracket}
          rehearsalRunId={runId}
        />
      ) : null}
      <RehearsalDurationSyncPanel runId={runId} />
      <RehearsalCleanupPanel runId={runId} />
    </div>
  );
}
