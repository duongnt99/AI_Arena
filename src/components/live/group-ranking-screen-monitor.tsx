"use client";

import { useMemo, useState, useTransition } from "react";
import { EyeOff, Eye, Maximize2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/form";
import { groupRankingGridLayout } from "@/server/domain/live-screen";
import { type LiveScreenTileTarget } from "@/components/live/live-screen-viewer-tile";
import { TheaterVideoShell } from "@/components/live/theater-video-shell";
import { LiveScreenMonitorProvider } from "@/components/live/live-screen-monitor-provider";
import { LiveScreenPresenceTile } from "@/components/live/live-screen-presence-tile";
import { LiveScreenFocusedVideo } from "@/components/live/live-screen-focused-video";
import { recordLiveScreenBenchmarkMarker } from "@/lib/live-screen-benchmark-client";
import { requestLiveScreenFocusRefresh } from "@/lib/live-screen-focus-client";
import { setEmergencyHideAction } from "@/server/actions/live-screen-actions";
import { cn } from "@/lib/utils";

export type GroupRankingMonitorTeam = LiveScreenTileTarget & {
  matchParticipantId: string;
  emergencyHidden: boolean;
};

export function GroupRankingScreenMonitor({
  contestSessionId,
  matchId,
  teams,
  pitchRegistrationId,
  viewRegistrationId,
  followPitchTeam,
  onManualViewRegistrationId,
  allowEmergencyHide = true,
  monitorMode = "admin",
  enableThumbnails = true,
}: {
  contestSessionId: string;
  matchId: string;
  teams: GroupRankingMonitorTeam[];
  pitchRegistrationId: string | null;
  viewRegistrationId: string | null;
  followPitchTeam: boolean;
  onManualViewRegistrationId: (registrationId: string) => void;
  allowEmergencyHide?: boolean;
  monitorMode?: "admin" | "judge-readonly";
  enableThumbnails?: boolean;
}) {
  const [theaterFocus, setTheaterFocus] = useState(false);
  const viewTeam = teams.find((team) => team.registrationId === viewRegistrationId);

  const teamRefs = useMemo(
    () =>
      teams.map((team) => ({
        registrationId: team.registrationId,
        preferredParticipantId: team.preferredParticipantId,
      })),
    [teams],
  );

  const mediaRegistrationId =
    theaterFocus && viewTeam && !viewTeam.emergencyHidden
      ? viewTeam.registrationId
      : viewRegistrationId && viewTeam && !viewTeam.emergencyHidden && !theaterFocus
        ? viewRegistrationId
        : null;

  const [pending, startTransition] = useTransition();
  const layout = groupRankingGridLayout(teams.length);
  const visibleTeams = teams.filter((team) => !team.emergencyHidden);

  function toggleHide(team: GroupRankingMonitorTeam) {
    startTransition(async () => {
      const result = await setEmergencyHideAction({
        matchId,
        matchParticipantId: team.matchParticipantId,
        hidden: !team.emergencyHidden,
      });
      if (result.ok) {
        recordLiveScreenBenchmarkMarker("operator-emergency-hide-ok", {
          traceId: result.traceId ?? null,
          focusPushOk: result.focusPushOk ?? null,
        });
        requestLiveScreenFocusRefresh(contestSessionId);
        if (result.focusPushOk === false) {
          toast.warning("Đã ẩn trên DB — đang đồng bộ signaling; nếu màn LED chậm, thử refresh hoặc mở lại tab Operator.");
        } else {
          toast.success(result.message);
        }
      } else toast.error(result.message);
    });
  }

  function selectTeam(registrationId: string) {
    if (followPitchTeam) return;
    onManualViewRegistrationId(registrationId);
  }

  return (
    <LiveScreenMonitorProvider
      contestSessionId={contestSessionId}
      teams={teamRefs}
      mediaRegistrationId={mediaRegistrationId}
    >
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-semibold">Theo dõi màn hình — {teams.length} đội</h2>
          <p className="mt-1 text-sm text-slate-600">
            {monitorMode === "judge-readonly"
              ? followPitchTeam
                ? "Đang theo đội pitch — chỉ ảnh hưởng luồng HD trong tab của bạn."
                : "Xem HD thủ công — không thay đổi pitch sân khấu hay màn hình kỹ thuật."
              : followPitchTeam
                ? "Đang theo đội pitch — luồng HD và Venue/Overlay dùng cùng đội pitch."
                : "Xem HD thủ công — đội pitch trên sân khấu không đổi."}
          </p>
        </div>
        {viewTeam && !viewTeam.emergencyHidden ? (
          <div className="flex gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setTheaterFocus((value) => !value)}>
              {theaterFocus ? "Thu nhỏ theater" : "Phóng to (theater)"}
            </Button>
          </div>
        ) : null}
        {theaterFocus && viewTeam && !viewTeam.emergencyHidden ? (
          <TheaterVideoShell className="w-full max-w-5xl">
            <LiveScreenFocusedVideo
              competitorName={viewTeam.competitorName}
              variant="admin"
              className="h-full border-0"
            />
          </TheaterVideoShell>
        ) : null}
        <div
          className={cn("grid gap-3", theaterFocus && "opacity-80")}
          style={{
            gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
          }}
        >
          {teams.map((team) => {
            const isPitch = pitchRegistrationId === team.registrationId;
            const isHdView = viewRegistrationId === team.registrationId && !team.emergencyHidden;
            const showHdInCell = isHdView && !theaterFocus && mediaRegistrationId === team.registrationId;
            return (
              <div key={team.matchParticipantId} className="relative">
                <button
                  type="button"
                  disabled={followPitchTeam}
                  className={cn(
                    "w-full text-left transition ring-offset-2",
                    isHdView && "ring-2 ring-blue-500 rounded-xl",
                    team.emergencyHidden && "opacity-50",
                    followPitchTeam && "cursor-default",
                  )}
                  onClick={() => selectTeam(team.registrationId)}
                >
                  {showHdInCell ? (
                    <LiveScreenFocusedVideo competitorName={team.competitorName} variant="admin" />
                  ) : (
                    <LiveScreenPresenceTile
                      registrationId={team.registrationId}
                      competitorName={team.competitorName}
                      label={team.label}
                      focused={isHdView}
                      variant="admin"
                      contestSessionId={contestSessionId}
                      showThumbnail={enableThumbnails && !showHdInCell}
                    />
                  )}
                </button>
                <div className="absolute right-2 top-2 z-10 flex flex-wrap justify-end gap-1">
                  {allowEmergencyHide ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 bg-white/90 px-2"
                      disabled={pending}
                      onClick={(event) => {
                        event.stopPropagation();
                        toggleHide(team);
                      }}
                      title={team.emergencyHidden ? "Bật lại luồng" : "Emergency hide"}
                    >
                      {team.emergencyHidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    </Button>
                  ) : null}
                  {isPitch ? (
                    <Badge tone="gold" className="h-7 px-2 text-[10px]">Đang pitch</Badge>
                  ) : null}
                  {isHdView ? (
                    <span className="inline-flex h-7 items-center rounded-md bg-blue-600 px-2 text-[10px] font-semibold text-white">
                      <Maximize2 className="mr-1 h-3 w-3" /> Đang xem HD
                    </span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        {visibleTeams.length === 0 ? (
          <Card>
            <p className="text-sm text-slate-600">Tất cả luồng đang bị ẩn khẩn.</p>
          </Card>
        ) : null}
      </section>
    </LiveScreenMonitorProvider>
  );
}
