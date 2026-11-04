"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatTimerClock } from "@/server/domain/match-setup";
import { groupRankingGridLayout } from "@/server/domain/live-screen";
import { activeTimer, useEventState, type LiveMatch } from "@/components/live/use-event-state";
import { LiveScreenMonitorProvider } from "@/components/live/live-screen-monitor-provider";
import { LiveScreenPresenceTile } from "@/components/live/live-screen-presence-tile";
import { LiveScreenFocusedVideo } from "@/components/live/live-screen-focused-video";
import { useCurrentLiveScreenContext } from "@/components/live/use-current-live-screen-context";
import type { GroupRankingScreenParticipant } from "@/server/services/live-screen-service";
import { shouldShowVenuePitchTheater, venueMediaRegistrationId } from "@/lib/venue-theater-mode";

const VENUE_SHELL =
  "flex aspect-video w-full max-w-full flex-col overflow-hidden bg-[#fffaf8] text-[#0b1f3a] shadow-lg ring-1 ring-slate-200";

function VenueMonitorBody({
  match,
  participants,
  focusTeam,
  displayFocusRegistrationId,
  pitchActive,
  overviewMode,
  setOverviewMode,
  pitchTimer,
  globalTimer,
  shellRef,
  venueFullscreen,
  toggleVenueFullscreen,
  venueThumbnailsEnabled,
  contestSessionId,
}: {
  match: LiveMatch;
  participants: GroupRankingScreenParticipant[];
  focusTeam?: GroupRankingScreenParticipant;
  displayFocusRegistrationId: string;
  pitchActive: boolean;
  overviewMode: boolean;
  setOverviewMode: (v: boolean) => void;
  pitchTimer: { remainingSeconds?: number; durationSeconds?: number; status?: string } | undefined;
  globalTimer: { remainingSeconds: number; durationSeconds?: number } | null | undefined;
  shellRef: React.RefObject<HTMLDivElement | null>;
  venueFullscreen: boolean;
  toggleVenueFullscreen: () => void;
  venueThumbnailsEnabled: boolean;
  contestSessionId: string;
}) {
  const layout = groupRankingGridLayout(participants.length);
  const remaining = pitchTimer?.remainingSeconds ?? globalTimer?.remainingSeconds ?? 0;

  if (focusTeam && shouldShowVenuePitchTheater({ hasFocusTeam: true, overviewMode })) {
    return (
      <div ref={shellRef} className={VENUE_SHELL}>
        <div className="flex justify-end gap-2 px-4 pt-2">
          <Button type="button" size="sm" variant="outline" onClick={() => setOverviewMode(true)}>
            Trở về tổng quan
          </Button>
          <Button type="button" size="sm" onClick={() => void toggleVenueFullscreen()}>
            {venueFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </Button>
        </div>
        <header className="flex flex-col gap-2 border-b border-slate-200 bg-white px-6 py-4 sm:flex-row sm:items-center sm:justify-between md:px-8">
          <div>
            <p className="text-sm font-semibold uppercase tracking-widest text-[#b8860b]">{match!.round} · Pitch</p>
            <h1 className="display text-3xl font-bold text-[#0b1f3a] md:text-4xl">{focusTeam.competitorName}</h1>
            {match.problem?.title ? (
              <p className="mt-1 text-sm text-slate-600">Đề: {match.problem.title}</p>
            ) : null}
          </div>
          {globalTimer ? (
            <div className="text-right text-sm text-slate-600">
              {globalTimer.durationSeconds != null ? (
                <p>Chuẩn {formatTimerClock(globalTimer.durationSeconds)}</p>
              ) : null}
              <p className="font-mono text-3xl font-bold tabular-nums text-[#0b1f3a] md:text-4xl">
                Còn {formatTimerClock(globalTimer.remainingSeconds)}
              </p>
            </div>
          ) : null}
        </header>
        <div className="grid flex-1 grid-cols-3 gap-4 p-6">
          <div className="col-span-2 min-h-0">
            <LiveScreenFocusedVideo
              variant="venue"
              className="h-full"
              competitorName={focusTeam.competitorName}
              registrationId={focusTeam.registrationId}
            />
          </div>
          <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-[#1d4ed8] bg-white p-6 shadow-md">
            <p className="text-sm font-semibold uppercase tracking-wide text-[#1d4ed8]">Pitch timer</p>
            {pitchTimer?.durationSeconds != null ? (
              <p className="mt-2 text-sm text-slate-600">
                Chuẩn {formatTimerClock(pitchTimer.durationSeconds)}
              </p>
            ) : null}
            <p className="mt-2 font-mono text-6xl font-bold tabular-nums text-[#0b1f3a] md:text-7xl">
              {formatTimerClock(remaining)}
            </p>
            <p className="mt-1 text-xs font-medium text-slate-500">Còn lại</p>
            <p className="mt-2 text-sm font-medium text-slate-700">{pitchTimer?.status ?? match!.status}</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={shellRef} className={VENUE_SHELL}>
      <div className="flex justify-end gap-2 px-4 pt-2">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!focusTeam}
          title={focusTeam ? undefined : "Chưa chọn đội pitch"}
          onClick={() => setOverviewMode(false)}
        >
          Phóng to đội pitch/focus
        </Button>
        <Button type="button" size="sm" onClick={() => void toggleVenueFullscreen()}>
          Trình chiếu toàn màn hình
        </Button>
      </div>
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4 md:px-8">
        <div>
          <p className="text-sm font-semibold uppercase tracking-widest text-[#b8860b]">{match!.round}</p>
          <h1 className="display text-3xl font-bold md:text-4xl">{match!.status}</h1>
          {match.problem?.title ? (
            <p className="mt-1 text-sm text-slate-600">Đề: {match.problem.title}</p>
          ) : null}
        </div>
        {globalTimer ? (
          <div className="text-right">
            {globalTimer.durationSeconds != null ? (
              <p className="text-xs text-slate-500">Chuẩn {formatTimerClock(globalTimer.durationSeconds)}</p>
            ) : null}
            <p className="font-mono text-5xl font-bold tabular-nums text-[#0b1f3a] md:text-6xl">
              Còn {formatTimerClock(globalTimer.remainingSeconds)}
            </p>
          </div>
        ) : null}
      </header>
      <div
        className="grid flex-1 gap-3 p-6"
        style={{
          gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
        }}
      >
        {participants.map((team) => (
          <LiveScreenPresenceTile
            key={team.registrationId}
            registrationId={team.registrationId}
            competitorName={team.competitorName}
            focused={team.registrationId === displayFocusRegistrationId}
            variant="venue"
            className="h-full min-h-0"
            contestSessionId={contestSessionId}
            showThumbnail={venueThumbnailsEnabled}
          />
        ))}
      </div>
    </div>
  );
}

export function VenueGroupRankingScreen({ rehearsalRunId }: { rehearsalRunId?: string } = {}) {
  const data = useEventState(1000, rehearsalRunId);
  const liveContext = useCurrentLiveScreenContext(3000, rehearsalRunId).context;
  const shellRef = useRef<HTMLDivElement>(null);
  const [venueFullscreen, setVenueFullscreen] = useState(false);
  const [overviewMode, setOverviewMode] = useState(false);

  useEffect(() => {
    const onChange = () => setVenueFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  async function toggleVenueFullscreen() {
    const el = shellRef.current;
    if (!el) return;
    if (!document.fullscreenElement) await el.requestFullscreen();
    else await document.exitFullscreen();
  }

  const match = data?.match;
  const globalTimer = activeTimer(match?.timers);
  const pitchTimer = match?.timers?.find((timer) => timer.kind === "PITCH");
  const pitchActive = match?.status === "PITCH";
  const focusRegistrationId =
    liveContext?.format === "GROUP_RANKING" ? liveContext.focusRegistrationId : null;
  const participants =
    liveContext?.format === "GROUP_RANKING" ? liveContext.participants : [];
  const contestSessionId =
    liveContext?.format === "GROUP_RANKING" ? liveContext.contestSessionId : null;

  const participantsKey = participants.map((p) => p.registrationId).join(",");
  const teamRefs = useMemo(
    () =>
      participants.map((p) => ({
        registrationId: p.registrationId,
        preferredParticipantId: p.preferredParticipantId,
      })),
    [participantsKey, participants],
  );

  const focusTeam =
    focusRegistrationId != null
      ? participants.find((p) => p.registrationId === focusRegistrationId)
      : undefined;
  const mediaRegistrationId = venueMediaRegistrationId({
    focusRegistrationId: focusTeam?.registrationId ?? focusRegistrationId,
    overviewMode,
  });
  const venueThumbnailsEnabled =
    liveContext?.format === "GROUP_RANKING" ? liveContext.venueScreenThumbnailsEnabled : false;

  if (!match) {
    const loaded = data !== null;
    const emptyMessage = rehearsalRunId
      ? "Chưa có phiên rehearsal — mở vòng (Open round) trên Control Room của run này."
      : "Chưa có phiên Production hiện tại — không hiển thị session Rehearsal trên trang này.";
    return (
      <div className="flex aspect-video w-full flex-col items-center justify-center gap-3 bg-[#fffaf8] p-8 text-center text-[#0b1f3a]">
        <p className="text-2xl font-semibold md:text-3xl">{loaded ? emptyMessage : "Đang tải…"}</p>
        {loaded && !rehearsalRunId ? (
          <p className="max-w-xl text-sm text-slate-600">
            Đang diễn tập? Dùng <strong>/admin/finals-rehearsal/[runId]/venue</strong> (đăng nhập staff trên máy LED).
          </p>
        ) : null}
        {loaded && rehearsalRunId ? (
          <p className="max-w-xl text-sm text-slate-600">
            API: <code className="text-xs">/api/rehearsal/{rehearsalRunId}/event-state</code> — cần đăng nhập staff trên
            trình duyệt LED.
          </p>
        ) : null}
      </div>
    );
  }

  if (match.format !== "GROUP_RANKING" || participants.length === 0 || !contestSessionId) {
    return (
      <div className="flex aspect-video w-full items-center justify-center bg-[#fffaf8] p-8 text-center text-[#0b1f3a]">
        <div>
          <p className="text-xl font-semibold text-[#b8860b]">{match.round}</p>
          <h1 className="display mt-4 text-5xl font-bold">
            {match.competitorA?.name ?? "—"} vs {match.competitorB?.name ?? "—"}
          </h1>
        </div>
      </div>
    );
  }

  return (
    <LiveScreenMonitorProvider
      contestSessionId={contestSessionId}
      teams={teamRefs}
      mediaRegistrationId={mediaRegistrationId}
    >
      <VenueMonitorBody
        match={match}
        participants={participants}
        focusTeam={focusTeam}
        displayFocusRegistrationId={focusTeam?.registrationId ?? focusRegistrationId ?? participants[0].registrationId}
        pitchActive={pitchActive}
        overviewMode={overviewMode}
        setOverviewMode={setOverviewMode}
        pitchTimer={pitchTimer}
        globalTimer={globalTimer}
        shellRef={shellRef}
        venueFullscreen={venueFullscreen}
        toggleVenueFullscreen={() => void toggleVenueFullscreen()}
        venueThumbnailsEnabled={venueThumbnailsEnabled}
        contestSessionId={contestSessionId}
      />
    </LiveScreenMonitorProvider>
  );
}
