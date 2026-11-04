import Link from "next/link";
import { Badge, Card } from "@/components/ui/form";
import { matchSessionResultStatusLabel, matchStatusLabel } from "@/lib/status-labels";
import { GroupRankingLeaderboard } from "@/components/admin/group-ranking-leaderboard";
import { GroupRankingSessionOps } from "@/components/admin/group-ranking-session-ops";
import { buildSessionLeaderboard } from "@/server/services/final-session-admin-service";
import { previewSessionRanking } from "@/server/services/final-session-service";
import { parseCompetitionSettings } from "@/config/competition-settings";
import { prisma } from "@/lib/db/prisma";
import { listChallengeBankForCompetition } from "@/server/services/match-challenge-service";
import { AdminJudgeScoreReopenPanel } from "@/components/admin/admin-judge-score-reopen-panel";
import { judgeScoreAdminReopenEligibility } from "@/server/domain/score-reopen-policy";

export async function GroupRankingSessionDetail({
  matchId,
  judges,
  canReopenScores = false,
  backHref = "/admin/bracket",
  manHinhHref,
}: {
  matchId: string;
  judges: Array<{ id: string; label: string }>;
  canReopenScores?: boolean;
  backHref?: string;
  manHinhHref?: string;
}) {
  const match = await prisma.match.findUniqueOrThrow({
    where: { id: matchId },
    include: {
      round: true,
      challenge: { select: { id: true, title: true } },
      participants: { include: { finalist: true }, orderBy: { displayOrder: "asc" } },
      judgeAssignments: {
        include: {
          judge: { select: { name: true, email: true } },
          scores: true,
        },
      },
      timers: true,
    },
  });

  const finalistNameById = new Map(match.participants.map((p) => [p.finalistId, p.finalist.displayName]));
  const judgeReopenRows = match.judgeAssignments.flatMap((assignment) =>
    assignment.scores
      .filter((score) => score.status === "SUBMITTED")
      .map((score) => {
        const reopen = judgeScoreAdminReopenEligibility({
          hasPermission: canReopenScores,
          judgeScoreStatus: score.status,
          matchStatus: match.status,
          sessionResultStatus: match.resultStatus,
        });
        return {
          judgeScoreId: score.id,
          judgeLabel: assignment.judge.name || assignment.judge.email,
          competitorLabel: finalistNameById.get(score.competitorId) ?? score.competitorId,
          assignmentStatus: assignment.status,
          scoreStatus: score.status,
          totalNormalized: score.totalNormalized.toString(),
          overallComment: score.overallComment,
          canAdminReopen: reopen.canAdminReopen,
          reopenBlockReason: reopen.reopenBlockReason,
        };
      }),
  );

  const [board, previewResult, nextSession, challenges] = await Promise.all([
    buildSessionLeaderboard(matchId).catch(() => null),
    previewSessionRanking(matchId).catch(() => null),
    prisma.match.findFirst({
      where: {
        competitionId: match.competitionId,
        format: "GROUP_RANKING",
        code: { gt: match.code },
      },
      orderBy: { code: "asc" },
      select: { id: true, round: { select: { displayName: true } } },
    }),
    listChallengeBankForCompetition(match.competitionId),
  ]);

  const judgesSubmitted = match.judgeAssignments.filter((a) => a.status === "SUBMITTED").length;
  const judgesAssigned = match.judgeAssignments.length;
  const competition = await prisma.competition.findUniqueOrThrow({
    where: { id: match.competitionId },
    select: { settings: true },
  });
  const judgesConfiguredMin = parseCompetitionSettings(competition.settings).numberOfJudgesPerMatch;
  const judgesRequired = Math.max(judgesConfiguredMin, judgesAssigned);

  return (
    <div className="space-y-6">
      <p className="text-sm">
        <Link href={backHref} className="underline">← Control room</Link>
        {" · "}
        <Link href="/admin/scoring" className="underline">Chấm chung kết</Link>
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="display text-3xl">{match.round.displayName} · {match.code}</h1>
        <Badge>{matchStatusLabel(match.status)}</Badge>
        <Badge tone="blue">{matchSessionResultStatusLabel(match.resultStatus)}</Badge>
        <Badge tone="slate">GROUP_RANKING</Badge>
      </div>

      {previewResult ? (
        <Card>
          <h2 className="font-semibold">Preview kết quả (nội bộ BTC)</h2>
          <p className="mt-1 text-sm text-slate-600">
            Rubric khóa v{previewResult.rubric.versionNumber} · tie-break {previewResult.tieBreakCode}
          </p>
          <p className="mt-2 text-sm">
            {previewResult.judgingComplete && previewResult.ranking.needsVerdict
              ? "Cần quyết định hòa tại ranh giới tổng điểm trước khi chốt đội đi tiếp."
              : `Đội đi tiếp (dự kiến): ${previewResult.ranking.qualifiedFinalistIds.length}`}
          </p>
        </Card>
      ) : (
        <Card>
          <p className="text-sm text-slate-600">Chưa có preview xếp hạng (thiếu rubric hoặc chưa chấm).</p>
        </Card>
      )}

      <GroupRankingSessionOps
        session={match}
        judges={judges}
        judgesSubmitted={judgesSubmitted}
        judgesAssigned={judgesAssigned}
        judgesConfiguredMin={judgesConfiguredMin}
        judgesRequired={judgesRequired}
        judgingComplete={previewResult?.judgingComplete ?? board?.judgingComplete ?? false}
        cutoffTie={board?.cutoffTie ?? previewResult?.ranking.cutoffTie ?? null}
        verdictTeamLabels={Object.fromEntries(
          match.participants.map((p) => [p.finalistId, p.finalist.displayName]),
        )}
        challenges={challenges}
        manHinhHref={manHinhHref ?? `/admin/bracket/${match.id}/man-hinh`}
        sessionDetailHref={`/admin/bracket/${match.id}`}
        nextSessionId={nextSession?.id}
        nextSessionLabel={nextSession?.round.displayName}
      />

      {board ? (
        <GroupRankingLeaderboard
          matchId={match.id}
          matchCode={board.matchCode}
          qualificationCount={board.qualificationCount}
          judgingComplete={board.judgingComplete}
          needsVerdict={board.needsVerdict}
          rows={board.rows}
          showAdminLink={false}
          cutoffTie={board.cutoffTie}
          tieBreakLabel={board.tieBreakCode}
          resultStatus={board.resultStatus}
        />
      ) : null}

      {canReopenScores ? (
        <Card>
          <h2 className="font-semibold">Mở lại phiếu chấm (Admin)</h2>
          <p className="mt-1 text-sm text-slate-600">
            Mở lại từng phiếu BGK đã nộp — không ảnh hưởng giám khảo hoặc đội khác.
          </p>
          <div className="mt-4">
            <AdminJudgeScoreReopenPanel
              matchId={match.id}
              revalidatePath={`/admin/bracket/${match.id}`}
              rows={judgeReopenRows}
            />
          </div>
        </Card>
      ) : null}

      <Card>
        <h2 className="font-semibold">Thành viên session</h2>
        <ul className="mt-2 space-y-1 text-sm">
          {match.participants.map((p) => (
            <li key={p.id}>
              #{p.displayOrder + 1} {p.finalist.displayName} — <span className="text-slate-500">{p.status}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
