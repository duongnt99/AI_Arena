import Link from "next/link";
import { Badge, Card } from "@/components/ui/form";
import { formatScoreDisplay } from "@/server/domain/scoring";
import type {
  AggregateCutoffTieState,
  FinalSessionRankingRow,
} from "@/server/domain/final-session-ranking";
import { AggregateCutoffTiePanel } from "@/components/admin/aggregate-cutoff-tie-panel";

export type LeaderboardRow = FinalSessionRankingRow & {
  teamName: string;
  judgesSubmitted: number;
  judgesRequired: number;
};

export function GroupRankingLeaderboard({
  matchCode,
  matchId,
  qualificationCount,
  judgingComplete,
  needsVerdict,
  rows,
  showAdminLink = true,
  cutoffTie = null,
  tieBreakLabel = "FEASIBILITY",
  resultStatus,
}: {
  matchCode: string;
  matchId: string;
  qualificationCount: number;
  judgingComplete: boolean;
  needsVerdict: boolean;
  rows: LeaderboardRow[];
  showAdminLink?: boolean;
  cutoffTie?: AggregateCutoffTieState | null;
  tieBreakLabel?: string;
  resultStatus?: string;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
        <div>
          <p className="font-semibold">{matchCode} — Leaderboard</p>
          <p className="text-xs text-slate-600">
            Cutoff: top {qualificationCount} ·{" "}
            {judgingComplete ? "Đủ điểm BGK" : "Chưa đủ điểm BGK"}
          </p>
        </div>
        {needsVerdict ? <Badge tone="gold">NEEDS_VERDICT</Badge> : null}
        {showAdminLink ? (
          <Link href={`/admin/bracket/${matchId}`} className="text-sm font-medium underline">
            Session detail
          </Link>
        ) : null}
      </div>
      {judgingComplete && cutoffTie ? (
        <div className="border-b border-slate-200 px-4 py-3">
          <AggregateCutoffTiePanel
            cutoffTie={cutoffTie}
            rows={rows}
            tieBreakLabel={tieBreakLabel}
            persistedNeedsVerdict={resultStatus === "NEEDS_VERDICT"}
          />
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="min-w-[720px] w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-3 py-2">Hạng</th>
              <th className="px-3 py-2">Đội</th>
              <th className="px-3 py-2">BGK nộp</th>
              <th className="px-3 py-2">Tổng</th>
              <th className="px-3 py-2">{tieBreakLabel}</th>
              <th className="px-3 py-2">Quyết định</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const qualifiedRow = row.qualified;
              const inTieGroup = cutoffTie?.tieGroupFinalistIds.includes(row.finalistId) ?? false;
              return (
                <tr
                  key={row.participantId}
                  className={`border-t ${qualifiedRow && judgingComplete ? "bg-emerald-50/60" : ""} ${inTieGroup && judgingComplete ? "bg-amber-50/50" : ""}`}
                >
                  <td className="px-3 py-2 font-medium">{row.rank}</td>
                  <td className="px-3 py-2">{row.teamName}</td>
                  <td className="px-3 py-2">{row.judgesSubmitted}/{row.judgesRequired}</td>
                  <td className="px-3 py-2">{formatScoreDisplay(row.aggregateScore)}</td>
                  <td className="px-3 py-2">{formatScoreDisplay(row.tieBreakScore)}</td>
                  <td className="px-3 py-2">{row.decisionType}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
