import Link from "next/link";
import { requireAnyRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { notFound } from "next/navigation";
import { Badge, Card } from "@/components/ui/form";
import { getRubricForJudgeAssignment } from "@/server/services/judge-portal-service";
import { formatScoreDisplay } from "@/server/domain/scoring";
import { countCompleteJudgeDrafts } from "@/server/domain/final-session-ranking";
import { JudgeDraftForm, JudgeSubmitForm } from "@/components/scoring/judge-score-forms";
import { GroupRankingJudgeView } from "@/components/scoring/group-ranking-judge-view";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyRole(["JUDGE", "ADMIN", "SUPER_ADMIN"]);
  const { id } = await params;
  const assignment = await prisma.judgeAssignment.findFirst({
    where: { matchId: id, judgeId: user.id },
    include: {
      match: {
        include: {
          competitorA: true,
          competitorB: true,
          participants: {
            where: { status: "ACTIVE" },
            include: { finalist: true },
            orderBy: { displayOrder: "asc" },
          },
        },
      },
      scores: { include: { items: true } },
    },
  });
  if (!assignment) notFound();

  const rubric = await getRubricForJudgeAssignment({
    competitionId: assignment.competitionId,
    scores: assignment.scores,
  });
  const locked = assignment.status === "SUBMITTED";

  if (assignment.match.format === "GROUP_RANKING") {
    const competitors = assignment.match.participants.map((participant) => ({
      id: participant.finalistId,
      displayName: participant.finalist.displayName,
    }));
    return (
      <GroupRankingJudgeView
        assignmentId={assignment.id}
        matchId={assignment.matchId}
        matchCode={assignment.match.code}
        locked={locked}
        competitors={competitors}
        rubricCriteria={
          rubric?.criteria.map((c) => ({
            id: c.id,
            titleVi: c.titleVi,
            weight: c.weight.toString(),
          })) ?? []
        }
        scores={assignment.scores}
      />
    );
  }

  const competitors = [assignment.match.competitorA, assignment.match.competitorB].filter(Boolean);
  const criterionIds = rubric?.criteria.map((c) => c.id) ?? [];
  const completeCount = countCompleteJudgeDrafts({
    requiredFinalistIds: competitors.map((c) => c!.id),
    requiredCriterionIds: criterionIds,
    scores: assignment.scores,
  });
  const canSubmit = completeCount >= competitors.length && competitors.length > 0;
  const submittedAt = assignment.scores.find((score) => score.submittedAt)?.submittedAt;

  return (
    <div className="mx-auto max-w-3xl p-6">
      <p className="text-sm">
        <Link href="/judge" className="text-slate-600 underline">← Danh sách trận</Link>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <h1 className="display text-3xl">Chấm trận {assignment.match.code}</h1>
        <Badge tone={locked ? "green" : "gold"}>{locked ? "Đã nộp phiếu" : "Chưa nộp"}</Badge>
      </div>

      {locked ? (
        <Card className="mt-4 border-emerald-200 bg-emerald-50">
          <p className="font-semibold text-emerald-900">Phiếu của bạn đã được ghi nhận.</p>
          {submittedAt ? (
            <p className="mt-1 text-sm text-emerald-800">
              Nộp lúc {submittedAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}.
            </p>
          ) : null}
        </Card>
      ) : null}

      {competitors.map((competitor) => {
        const draft = assignment.scores.find((score) => score.competitorId === competitor!.id);
        return (
          <Card key={competitor!.id} className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{competitor!.displayName}</h2>
              {draft ? (
                <Badge tone={locked ? "green" : "blue"}>
                  {locked ? "Đã nộp" : "Đã lưu nháp"} · {formatScoreDisplay(draft.totalNormalized.toString())}
                </Badge>
              ) : (
                <Badge>Chưa lưu nháp</Badge>
              )}
            </div>
            {locked ? null : (
              <JudgeDraftForm
                assignmentId={assignment.id}
                competitorId={competitor!.id}
                matchId={assignment.matchId}
                locked={locked}
                overallComment={draft?.overallComment ?? ""}
                criteria={
                  rubric?.criteria.map((c) => ({
                    id: c.id,
                    titleVi: c.titleVi,
                    weight: c.weight.toString(),
                    rawScore: draft?.items.find((item) => item.criterionId === c.id)?.rawScore.toString() ?? "",
                  })) ?? []
                }
              />
            )}
          </Card>
        );
      })}

      {!locked ? (
        <JudgeSubmitForm
          assignmentId={assignment.id}
          matchId={assignment.matchId}
          locked={locked}
          canSubmit={canSubmit}
        />
      ) : null}
    </div>
  );
}
