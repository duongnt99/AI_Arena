"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { formatTimerClock } from "@/server/domain/match-setup";
import { activeTimer, useEventState } from "@/components/live/use-event-state";
import { MatchDualScreenMonitor, type MatchScreenSide } from "@/components/live/match-dual-screen-monitor";
import { LiveScreenViewerTile } from "@/components/live/live-screen-viewer-tile";
import { useCurrentLiveScreenContext } from "@/components/live/use-current-live-screen-context";
import { resolveGroupRankingFocusParticipant } from "@/lib/group-ranking-focus-display";
import { LiveScreenPitchSyncPlaceholder } from "@/components/live/live-screen-pitch-sync-placeholder";

function RehearsalOverlayInner() {
  const params = useParams<{ runId: string }>();
  const runId = params.runId;
  const data = useEventState(1000, runId);
  const { context, accessDenied } = useCurrentLiveScreenContext(3000, runId);
  const compact = useSearchParams().get("compact") === "1";
  const match = data?.match;
  const timer = activeTimer(match?.timers);
  const isGroup = match?.format === "GROUP_RANKING";
  const { participant: focusTeam } = resolveGroupRankingFocusParticipant(context);
  const pitchSyncPending =
    context?.format === "GROUP_RANKING" &&
    Boolean(context.focusRegistrationId) &&
    !focusTeam;

  return (
    <div className="min-h-screen bg-transparent p-4 text-white">
      <p className="mb-2 text-xs text-amber-300">
        <Link href={`/admin/finals-rehearsal/${runId}`} className="underline">Control</Link> · REHEARSAL OBS
      </p>
      {!match ? (
        <p className="inline-flex rounded-xl bg-black/85 px-4 py-3 font-semibold shadow-xl">Đang chờ trận rehearsal</p>
      ) : (
        <div className="space-y-4">
          <div className="inline-block max-w-5xl rounded-2xl border border-white/15 bg-black/85 px-5 py-4 shadow-2xl backdrop-blur-sm">
            <div className={compact ? "text-xl font-semibold" : "text-4xl font-semibold"}>
              {isGroup ? (
                <>
                  {match.round}
                  {match.presentationTeamName ? (
                    <span className="ml-3 text-2xl text-amber-300">· {match.presentationTeamName}</span>
                  ) : null}
                </>
              ) : (
                <>
                  {match.competitorA?.name} <span className="text-white/55">vs</span> {match.competitorB?.name}
                </>
              )}
              {timer ? (
                <span className="ml-4 rounded-lg bg-white/10 px-2 font-mono tabular-nums text-amber-300">
                  {formatTimerClock(timer.remainingSeconds)}
                </span>
              ) : null}
            </div>
            {match.problem?.title ? (
              <p className={compact ? "mt-2 text-sm text-white/85" : "mt-3 text-xl text-white/90"}>{match.problem.title}</p>
            ) : null}
            {!compact && match.problem?.prompt ? (
              <p className="mt-2 max-w-4xl whitespace-pre-wrap text-lg leading-7 text-white/75">{match.problem.prompt}</p>
            ) : null}
          </div>
          {!compact && context?.format === "HEAD_TO_HEAD" ? (
            <MatchDualScreenMonitor
              contestSessionId={context.contestSessionId}
              sides={context.sides as [MatchScreenSide, MatchScreenSide]}
              variant="overlay"
            />
          ) : null}
          {!compact && pitchSyncPending ? <LiveScreenPitchSyncPlaceholder variant="overlay" /> : null}
          {!compact && context?.format === "GROUP_RANKING" && focusTeam ? (
            <LiveScreenViewerTile
              contestSessionId={context.contestSessionId}
              target={focusTeam}
              subscribeMedia
              variant="overlay"
            />
          ) : null}
          {!compact && accessDenied ? (
            <p className="inline-flex rounded-xl bg-black/85 px-4 py-2 text-sm text-amber-200 shadow-xl">
              Đăng nhập staff để xem màn hình rehearsal.
            </p>
          ) : null}
        </div>
      )}
    </div>
  );
}

export default function RehearsalOverlayPage() {
  return (
    <Suspense
      fallback={
        <p className="m-4 inline-flex rounded-xl bg-black/85 px-4 py-3 text-white">Đang tải overlay rehearsal</p>
      }
    >
      <RehearsalOverlayInner />
    </Suspense>
  );
}
