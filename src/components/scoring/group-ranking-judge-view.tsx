import Link from "next/link";
import { Badge, Card } from "@/components/ui/form";
import { formatScoreDisplay } from "@/server/domain/scoring";
import { countCompleteJudgeDrafts } from "@/server/domain/final-session-ranking";
import { JudgeDraftForm, JudgeSubmitForm } from "@/components/scoring/judge-score-forms";

type Competitor = {
  id: string;
  displayName: string;
};

export function GroupRankingJudgeView({
  assignmentId,
  matchId,
  matchCode,
  locked,
  competitors,
  rubricCriteria,
  scores,
}: {
  assignmentId: string;
  matchId: string;
  matchCode: string;
  locked: boolean;
  competitors: Competitor[];
  rubricCriteria: Array<{ id: string; titleVi: string; weight: string }>;
  scores: Array<{
    competitorId: string;
    status: string;
    totalNormalized: { toString(): string };
    overallComment: string;
    items: Array<{ criterionId: string; rawScore: { toString(): string } }>;
  }>;
}) {
  const requiredIds = competitors.map((c) => c.id);
  const criterionIds = rubricCriteria.map((c) => c.id);
  const completeCount = countCompleteJudgeDrafts({
    requiredFinalistIds: requiredIds,
    requiredCriterionIds: criterionIds,
    scores,
  });
  const canSubmit = completeCount >= requiredIds.length && requiredIds.length > 0;

  return (
    <div className="mx-auto max-w-3xl p-6">
      <p className="text-sm">
        <Link href="/judge" className="text-slate-600 underline">← Danh sách trận</Link>
      </p>
      <p className="mt-2 text-sm">
        <Link href={`/judge/matches/${matchId}/man-hinh`} className="font-medium text-blue-700 underline">
          Màn hình theo dõi (chỉ xem)
        </Link>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <h1 className="display text-3xl">Chấm session {matchCode}</h1>
        <Badge tone={locked ? "green" : "gold"}>{locked ? "Đã nộp" : "Chưa nộp"}</Badge>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        Tiến độ: {completeCount} / {requiredIds.length} đội (đủ tiêu chí nháp)
      </p>

      {competitors.map((competitor) => {
        const draft = scores.find((score) => score.competitorId === competitor.id);
        const complete = countCompleteJudgeDrafts({
          requiredFinalistIds: [competitor.id],
          requiredCriterionIds: criterionIds,
          scores: draft ? [draft] : [],
        }) === 1;
        return (
          <Card key={competitor.id} className="mt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{competitor.displayName}</h2>
              {draft && complete ? (
                <Badge tone={locked ? "green" : "blue"}>
                  {locked ? "Đã nộp" : "Đã lưu nháp"} · {formatScoreDisplay(draft.totalNormalized.toString())}
                </Badge>
              ) : (
                <Badge>Chưa đủ tiêu chí</Badge>
              )}
            </div>
            {locked ? (
              <ul className="mt-3 space-y-1 text-sm">
                {rubricCriteria.map((c) => {
                  const item = draft?.items.find((row) => row.criterionId === c.id);
                  return <li key={c.id}>{c.titleVi}: {item ? item.rawScore.toString() : "—"}</li>;
                })}
              </ul>
            ) : (
              <JudgeDraftForm
                assignmentId={assignmentId}
                competitorId={competitor.id}
                matchId={matchId}
                locked={locked}
                overallComment={draft?.overallComment ?? ""}
                criteria={rubricCriteria.map((c) => ({
                  id: c.id,
                  titleVi: c.titleVi,
                  weight: c.weight,
                  rawScore: draft?.items.find((item) => item.criterionId === c.id)?.rawScore.toString() ?? "",
                }))}
              />
            )}
          </Card>
        );
      })}

      {!locked ? (
        <JudgeSubmitForm
          assignmentId={assignmentId}
          matchId={matchId}
          locked={locked}
          canSubmit={canSubmit}
          submitHint={`Cần lưu nháp đầy đủ tiêu chí cho ${requiredIds.length} đội trước khi nộp.`}
        />
      ) : null}
    </div>
  );
}
