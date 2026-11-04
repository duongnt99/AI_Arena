import { formatScoreDisplay } from "@/server/domain/scoring";
import { reviewStatusLabel } from "@/lib/status-labels";
import { AdminReopenScoreSheetForm } from "@/components/admin/admin-reopen-score-sheet-form";
import { adminReopenJudgeScoreAction } from "@/server/actions/score-reopen-actions";

export function AdminJudgeScoreReopenPanel({
  matchId,
  revalidatePath,
  rows,
}: {
  matchId: string;
  revalidatePath: string;
  rows: Array<{
    judgeScoreId: string;
    judgeLabel: string;
    competitorLabel: string;
    assignmentStatus: string;
    scoreStatus: string;
    totalNormalized: string;
    overallComment: string;
    canAdminReopen: boolean;
    reopenBlockReason: string | null;
  }>;
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-slate-500">Chưa có phiếu chấm đã nộp.</p>;
  }

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.judgeScoreId} className="rounded-xl border border-slate-200 p-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium">{row.judgeLabel}</span>
            <span className="text-slate-500">→</span>
            <span>{row.competitorLabel}</span>
            <span className="text-slate-500">
              Phiếu BGK: {reviewStatusLabel(row.assignmentStatus)} · Điểm: {reviewStatusLabel(row.scoreStatus)}
            </span>
            <span className="font-medium">Tổng {formatScoreDisplay(row.totalNormalized)}</span>
          </div>
          {row.overallComment ? (
            <p className="mt-1 text-xs text-slate-600">{row.overallComment}</p>
          ) : null}
          <AdminReopenScoreSheetForm
            idPrefix={`judge-reopen-${row.judgeScoreId}`}
            hidden={{
              judgeScoreId: row.judgeScoreId,
              revalidatePath,
            }}
            action={adminReopenJudgeScoreAction}
            disabled={!row.canAdminReopen}
            disabledReason={row.reopenBlockReason}
            summary="Mở lại chỉ phiếu này. Giám khảo và đội khác không bị ảnh hưởng."
          />
        </div>
      ))}
    </div>
  );
}
