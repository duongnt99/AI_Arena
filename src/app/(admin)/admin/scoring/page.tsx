import Link from "next/link";
import { prisma } from "@/lib/db/prisma";
import { Card, Badge } from "@/components/ui/form";
import { finalizeMatchIfReady } from "@/server/services/match-service";
import { formatScoreDisplay } from "@/server/domain/scoring";
import { matchStatusLabel, matchSessionResultStatusLabel } from "@/lib/status-labels";
import { GroupRankingLeaderboard } from "@/components/admin/group-ranking-leaderboard";
import { buildSessionLeaderboard } from "@/server/services/final-session-admin-service";
import { getProductionCompetition } from "@/server/services/competition-service";

export default async function Page() {
  const competition = await getProductionCompetition();
  const groupSessions = competition
    ? await prisma.match.findMany({
        where: {
          competitionId: competition.id,
          format: "GROUP_RANKING",
          status: { in: ["SCORING", "VERDICT", "LOCKED", "READY", "SPRINT", "PITCH"] },
        },
        orderBy: { code: "asc" },
      })
    : [];

  const groupLeaderboards = await Promise.all(
    groupSessions.map(async (session) => {
      try {
        const board = await buildSessionLeaderboard(session.id);
        return { session, board };
      } catch {
        return null;
      }
    }),
  );

  const legacyMatches = await prisma.match.findMany({
    where: {
      format: "HEAD_TO_HEAD",
      status: { in: ["SCORING", "VERDICT", "TIE_REVIEW", "NEEDS_VERDICT"] },
    },
    include: { judgeAssignments: { include: { scores: true } }, competitorA: true, competitorB: true },
  });
  const legacyProgress = await Promise.all(
    legacyMatches.map(async (match) => ({ match, summary: await finalizeMatchIfReady(match.id) })),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="display text-3xl">Chấm chung kết</h1>
        <p className="mt-2 text-sm text-slate-600">
          Session xếp hạng: leaderboard + cutoff. Chỉ Finalize khi đủ BGK/đội. FINALIZED và Publish là hai bước riêng.
        </p>
      </div>

      {groupLeaderboards.filter(Boolean).length === 0 ? (
        <p className="text-sm text-slate-600">Không có session GROUP_RANKING đang chấm.</p>
      ) : (
        groupLeaderboards
          .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry))
          .map(({ session, board }) => (
            <div key={session.id} className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{session.code}</h2>
                <Badge>{matchSessionResultStatusLabel(board.resultStatus)}</Badge>
                {!board.judgingComplete ? (
                  <Badge tone="gold">Chưa đủ BGK — không Finalize</Badge>
                ) : null}
              </div>
              <GroupRankingLeaderboard
                matchId={session.id}
                matchCode={board.matchCode}
                qualificationCount={board.qualificationCount}
                judgingComplete={board.judgingComplete}
                needsVerdict={board.needsVerdict}
                rows={board.rows}
                cutoffTie={board.cutoffTie}
                tieBreakLabel={board.tieBreakCode}
                resultStatus={board.resultStatus}
              />
            </div>
          ))
      )}

      {legacyProgress.length > 0 ? (
        <div className="space-y-3">
          <h2 className="font-semibold">Trận HEAD_TO_HEAD (legacy)</h2>
          {legacyProgress.map(({ match, summary }) => (
            <Link key={match.id} href={`/admin/bracket/${match.id}`} className="block">
              <Card>
                <div className="flex justify-between">
                  <p className="font-semibold">
                    {match.code}: {match.competitorA?.displayName ?? "—"} gặp {match.competitorB?.displayName ?? "—"}
                  </p>
                  <Badge>{matchStatusLabel(match.status)}</Badge>
                </div>
                {summary.ready ? (
                  <p className="text-sm">
                    {match.competitorA?.displayName ?? "A"} {formatScoreDisplay(summary.aggregateA)} —{" "}
                    {match.competitorB?.displayName ?? "B"} {formatScoreDisplay(summary.aggregateB)} — {summary.tieState}
                  </p>
                ) : (
                  <p className="text-sm text-amber-700">Chưa đủ điểm để chốt.</p>
                )}
              </Card>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}
