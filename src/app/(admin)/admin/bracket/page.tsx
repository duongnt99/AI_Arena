import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { Card, Badge } from "@/components/ui/form";
import { requirePermission } from "@/lib/auth/guards";
import type { Role } from "@/server/domain/permissions";
import { FinalsControlNavigation } from "@/components/admin/finals-control-navigation";
import { resolveCurrentGroupRankingMatchId } from "@/server/services/finals-navigation-service";
import { CreateEightTeamBracketForm, CreateScoringMatchForm } from "@/components/admin/match-setup-form";
import { PublicScoresToggle } from "@/components/admin/public-scores-toggle";
import { FinalsControlRoom } from "@/components/admin/finals-control-room";
import { getProductionCompetition } from "@/server/services/competition-service";
import { getFinalsControlRoomData } from "@/server/services/final-session-admin-service";
import { matchStatusLabel } from "@/lib/status-labels";

export default async function Page() {
  const user = await requirePermission("bracket:manage");
  const competition = await getProductionCompetition();
  const sessionNav = competition
    ? await resolveCurrentGroupRankingMatchId(competition.id)
    : { matchId: null, matchCode: null };
  const controlRoom = competition
    ? await getFinalsControlRoomData(competition.id)
    : null;

  const [legacyMatches, finalists, judges, rounds, challenges] = await Promise.all([
    prisma.match.findMany({
      where: competition
        ? { competitionId: competition.id, format: "HEAD_TO_HEAD", publicStatus: { not: "ARCHIVED" } }
        : { id: "__none__" },
      include: {
        round: true,
        competitorA: true,
        competitorB: true,
        judgeAssignments: { include: { judge: true } },
      },
      orderBy: { code: "asc" },
    }),
    prisma.finalist.findMany({
      where: { competitionId: competition?.id ?? "__none__", registration: { status: "SELECTED" } },
      include: { registration: { include: { team: true, owner: { include: { profile: true } } } } },
      orderBy: { seed: "asc" },
    }),
    prisma.roleAssignment.findMany({
      where: { role: "JUDGE", revokedAt: null },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    }),
    prisma.finalRound.findMany({
      where: { competitionId: competition?.id ?? "__none__" },
      orderBy: { order: "asc" },
    }),
    competition
      ? prisma.matchChallenge.findMany({
          where: { competitionId: competition.id },
          orderBy: { updatedAt: "desc" },
          select: { id: true, title: true },
        })
      : Promise.resolve([]),
  ]);

  const judgeOptions = judges.map((item) => ({
    id: item.user.id,
    label: item.user.name ? `${item.user.name} — ${item.user.email}` : item.user.email,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="display text-3xl">Điều hành Vòng Chung kết</h1>
        <p className="mt-2 text-sm text-slate-600">
          Control room cho 3 session xếp hạng (8→4→2→1). Bracket loại trực tiếp cũ vẫn hiển thị bên dưới nếu có.
        </p>
      </div>

      <PublicScoresToggle enabled={competition?.settings.publicScoresEnabled ?? false} />

      <FinalsControlNavigation
        mode="production"
        roles={user.roles as Role[]}
        currentMatchId={sessionNav.matchId}
        currentMatchCode={sessionNav.matchCode}
      />

      {controlRoom ? <FinalsControlRoom data={controlRoom} judges={judgeOptions} /> : null}

      {legacyMatches.length === 0 &&
      !controlRoom?.hasGroupRanking &&
      competition?.slug !== "prompt-off-vietnam-2026" ? (
        <Card>
          <h2 className="font-semibold">Khởi tạo sơ đồ loại trực tiếp (legacy)</h2>
          <div className="mt-3"><CreateEightTeamBracketForm /></div>
        </Card>
      ) : null}

      {legacyMatches.length > 0 ? (
        <>
          <Card className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-semibold">Bracket HEAD_TO_HEAD (legacy)</p>
              <p className="text-sm text-slate-600">Các trận đối đầu cũ — không ảnh hưởng session xếp hạng.</p>
            </div>
            <Link href="/scoreboard" target="_blank" className="font-semibold text-blue-700 underline">
              Bảng đấu công khai
            </Link>
          </Card>

          <Card>
            <details>
              <summary className="cursor-pointer font-semibold">Tạo trận riêng lẻ (legacy)</summary>
              <div className="mt-4">
                <CreateScoringMatchForm
                  judgesPerMatch={competition?.settings.numberOfJudgesPerMatch ?? 3}
                  finalists={finalists.map((item) => ({
                    id: item.id,
                    label: `${item.displayName} (${item.registration.code})`,
                  }))}
                  judges={judgeOptions}
                  rounds={rounds.map((item) => ({
                    id: item.id,
                    label: `${item.displayName} (${matchStatusLabel(item.status)})`,
                  }))}
                  challenges={challenges}
                />
              </div>
            </details>
          </Card>

          <div className="space-y-2">
            <h2 className="font-semibold">Trận HEAD_TO_HEAD</h2>
            {legacyMatches.map((match) => (
              <Link key={match.id} href={`/admin/bracket/${match.id}`} className="block">
                <Card className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold">{match.round.displayName} · {match.code}</p>
                    <p className="text-sm">
                      {match.competitorA?.displayName ?? "—"} gặp {match.competitorB?.displayName ?? "—"}
                    </p>
                  </div>
                  <Badge>{matchStatusLabel(match.status)}</Badge>
                </Card>
              </Link>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
