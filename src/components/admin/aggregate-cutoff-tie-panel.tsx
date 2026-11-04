import type { AggregateCutoffTieState } from "@/server/domain/final-session-ranking";
import { formatScoreDisplay } from "@/server/domain/scoring";
import type { LeaderboardRow } from "@/components/admin/group-ranking-leaderboard";

export function AggregateCutoffTiePanel({
  cutoffTie,
  rows,
  tieBreakLabel = "FEASIBILITY",
  persistedNeedsVerdict = false,
}: {
  cutoffTie: AggregateCutoffTieState;
  rows: LeaderboardRow[];
  tieBreakLabel?: string;
  persistedNeedsVerdict?: boolean;
}) {
  if (!cutoffTie.needsVerdict && !persistedNeedsVerdict) return null;

  const rowByFinalist = new Map(rows.map((row) => [row.finalistId, row]));
  const tieRows = cutoffTie.tieGroupFinalistIds
    .map((id) => rowByFinalist.get(id))
    .filter((row): row is LeaderboardRow => Boolean(row));
  const autoRows = cutoffTie.automaticQualifiedFinalistIds
    .map((id) => rowByFinalist.get(id))
    .filter((row): row is LeaderboardRow => Boolean(row));

  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="font-semibold text-base">
        CẦN QUYẾT ĐỊNH — Có các đội bằng tổng điểm tại ranh giới đi tiếp.
      </p>
      <p className="mt-2">
        {cutoffTie.tieGroupFinalistIds.length} đội đang hòa tổng điểm · cần chọn{" "}
        <span className="font-semibold">{cutoffTie.remainingSlots}</span>/
        {cutoffTie.tieGroupFinalistIds.length} suất còn lại (Top {cutoffTie.qualificationCount}).
      </p>
      <p className="mt-2 text-amber-900">
        BGK hội ý và thống nhất đội được chọn. Các tiêu chí chi tiết chỉ mang tính tham khảo, không
        tự động phá hòa.
      </p>

      {autoRows.length > 0 ? (
        <div className="mt-4">
          <p className="font-medium">Đã chắc chắn đi tiếp (tổng điểm cao hơn nhóm hòa)</p>
          <ul className="mt-1 list-disc pl-5">
            {autoRows.map((row) => (
              <li key={row.finalistId}>
                {row.teamName} — tổng {formatScoreDisplay(row.aggregateScore)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tieRows.length > 0 ? (
        <div className="mt-4 overflow-x-auto">
          <p className="font-medium">Nhóm hòa tại ranh giới (chọn {cutoffTie.remainingSlots} đội)</p>
          <table className="mt-2 min-w-[480px] w-full text-left text-xs">
            <thead>
              <tr className="text-slate-600">
                <th className="py-1 pr-3">Đội</th>
                <th className="py-1 pr-3">Tổng</th>
                <th className="py-1 pr-3">{tieBreakLabel}</th>
              </tr>
            </thead>
            <tbody>
              {tieRows.map((row) => (
                <tr key={row.finalistId} className="border-t border-amber-200/80">
                  <td className="py-1.5 pr-3 font-medium">{row.teamName}</td>
                  <td className="py-1.5 pr-3">{formatScoreDisplay(row.aggregateScore)}</td>
                  <td className="py-1.5 pr-3">{formatScoreDisplay(row.tieBreakScore)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-amber-800">
            {tieBreakLabel} và các tiêu chí chi tiết chỉ để tham khảo, không tự động phá hòa.
          </p>
        </div>
      ) : null}
    </div>
  );
}
