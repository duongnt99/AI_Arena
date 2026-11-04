import Link from "next/link";
import type { PublicArenaParticipant } from "@/types/public-finals-arena";
import type { PublicTeamCardStatus } from "@/server/domain/public-finals-arena";
import type { ArenaRoundHistoryEntry } from "@/server/domain/finals-arena-enrichment";
import { cn } from "@/lib/utils";
import { formatTimerClock } from "@/server/domain/match-setup";
import type { PublicArenaTimer } from "@/types/public-finals-arena";

const STATUS_LABEL: Record<PublicTeamCardStatus, string> = {
  READY: "Sẵn sàng",
  LIVE: "Đang thi",
  JUDGING: "Đang chấm",
  QUALIFIED: "Đi tiếp",
  ELIMINATED: "Dừng cuộc chơi",
  CHAMPION: "Vô địch",
};

const STATUS_TONE: Record<PublicTeamCardStatus, string> = {
  READY: "bg-slate-100 text-slate-700",
  LIVE: "bg-red-600 text-white",
  JUDGING: "bg-amber-500 text-white",
  QUALIFIED: "bg-emerald-600 text-white",
  ELIMINATED: "bg-slate-500 text-white",
  CHAMPION: "bg-[#C9A227] text-[#0B1F3A]",
};

const ACHIEVEMENT_LABEL = {
  FINALIST: "Finalist",
  TOP_4: "Top 4",
  RUNNER_UP: "Á quân",
  CHAMPION: "Vô địch",
} as const;

function primaryTimer(timers: PublicArenaTimer[]) {
  return timers.find((timer) => timer.status === "RUNNING") ?? timers[0] ?? null;
}

function formatRoundLine(entry: ArenaRoundHistoryEntry): string {
  const parts: string[] = [entry.sessionCode + ":"];
  if (entry.aggregateScore != null) {
    parts.push(entry.aggregateScore);
  } else if (entry.outcomeLabel == null && entry.rank == null) {
    return `${entry.sessionCode}: —`;
  }
  if (entry.rank != null) {
    parts.push(`Hạng ${entry.rank}`);
  }
  if (entry.outcomeLabel) {
    parts.push(entry.outcomeLabel);
  }
  if (parts.length === 1) {
    return `${entry.sessionCode}: —`;
  }
  return parts.join(" — ");
}

function CardBody({
  participant,
  timers,
  size,
}: {
  participant: PublicArenaParticipant;
  timers: PublicArenaTimer[];
  size: "default" | "compact" | "large";
}) {
  const timer = primaryTimer(timers);
  const showScores = participant.aggregateScore != null;
  const hasMembers = participant.memberNames.length > 0;
  const hasHistory = participant.roundHistory.length > 0;
  const hasCriteria = participant.criterionBreakdown.length > 0;

  return (
    <>
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 bg-slate-50 px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500 sm:text-xs">
            Đội {participant.teamNumber}
          </p>
          <h3
            className={cn("truncate font-semibold text-slate-900", size === "large" ? "text-lg sm:text-xl" : "text-sm sm:text-base")}
            title={participant.name}
          >
            {participant.name}
          </h3>
          {participant.university ? (
            <p className="truncate text-[11px] text-slate-600 sm:text-xs" title={participant.university}>
              {participant.university}
            </p>
          ) : null}
        </div>
        <span
          className={cn(
            "shrink-0 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide sm:px-2.5 sm:py-1 sm:text-[10px]",
            STATUS_TONE[participant.cardStatus],
          )}
        >
          {STATUS_LABEL[participant.cardStatus]}
        </span>
      </div>
      <div className={cn("space-y-2 px-3 py-2.5 sm:px-4 sm:py-3", size === "large" ? "sm:py-4" : "")}>
        {timer?.remainingSeconds != null ? (
          <p className="font-mono text-base tabular-nums text-slate-800 sm:text-lg">
            {formatTimerClock(timer.remainingSeconds)}
            <span className="ml-2 text-[10px] font-sans text-slate-500 sm:text-xs">{timer.kind}</span>
          </p>
        ) : (
          <p className="text-xs text-slate-500 sm:text-sm">—</p>
        )}
        {showScores ? (
          <p className="text-[11px] text-slate-600 sm:text-xs">
            Phiên hiện tại: <span className="font-semibold">{participant.aggregateScore}</span>
            {participant.tieBreakScore ? (
              <span className="text-slate-500">
                {" "}
                · {participant.tieBreakCriterionLabel}: {participant.tieBreakScore}
              </span>
            ) : null}
          </p>
        ) : null}

        {hasMembers ? (
          <div className="text-[11px] text-slate-700 sm:text-xs">
            <p className="font-medium text-slate-800">Thành viên:</p>
            <ul className="mt-0.5 list-inside list-disc leading-snug">
              {participant.memberNames.map((name) => (
                <li key={name} className="truncate" title={name}>{name}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {hasHistory || hasCriteria ? (
          <details className="group rounded-lg border border-slate-200/80 bg-white/80 text-[11px] sm:text-xs">
            <summary className="cursor-pointer list-none px-2.5 py-1.5 font-medium text-slate-700 marker:content-none">
              Lịch sử vòng & tiêu chí
            </summary>
            <div className="space-y-1 border-t border-slate-100 px-2.5 py-2 text-slate-600">
              {participant.roundHistory.map((entry) => (
                <p key={entry.sessionCode} className="leading-snug">{formatRoundLine(entry)}</p>
              ))}
              {hasCriteria ? (
                <div className="mt-2 border-t border-slate-100 pt-2">
                  <p className="font-medium text-slate-700">Tiêu chí (TB phiên hiện tại)</p>
                  <ul className="mt-1 space-y-0.5">
                    {participant.criterionBreakdown.map((row) => (
                      <li key={row.code}>
                        {row.label}: <span className="font-medium">{row.average}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </details>
        ) : null}

        {participant.achievements.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {participant.achievements.map((badge) => (
              <span
                key={badge}
                className="rounded-md bg-[#0B1F3A]/5 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-[#0B1F3A] sm:text-[10px]"
              >
                {ACHIEVEMENT_LABEL[badge]}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </>
  );
}

export function PublicTeamCard({
  participant,
  timers,
  size = "default",
  highlight,
  detailHref,
}: {
  participant: PublicArenaParticipant;
  timers: PublicArenaTimer[];
  size?: "default" | "compact" | "large";
  highlight?: boolean;
  detailHref?: string | null;
}) {
  const className = cn(
    "block overflow-hidden rounded-2xl border bg-white shadow-sm transition hover:border-slate-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600",
    highlight && "ring-2 ring-[#C9A227]",
    size === "large" && "rounded-3xl",
    size === "compact" && "rounded-xl",
  );

  const href =
    detailHref === undefined
      ? `/scoreboard/matches/${participant.sessionMatchId}?team=${participant.finalistId}`
      : detailHref;

  if (!href) {
    return (
      <div className={className}>
        <CardBody participant={participant} timers={timers} size={size} />
      </div>
    );
  }

  return (
    <Link href={href} className={className}>
      <CardBody participant={participant} timers={timers} size={size} />
    </Link>
  );
}
