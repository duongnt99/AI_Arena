"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { LivePresentationControls } from "@/components/admin/live-presentation-controls";
import { GroupRankingManHinhReadonlyControls } from "@/components/live/group-ranking-man-hinh-readonly-controls";
import { useLiveScreenPresentationFocus } from "@/components/live/use-live-screen-presentation-focus";
import {
  GroupRankingScreenMonitor,
  type GroupRankingMonitorTeam,
} from "@/components/live/group-ranking-screen-monitor";
import {
  resolveHdViewRegistrationId,
  resolvePitchRegistrationId,
} from "@/server/domain/group-ranking-screen-focus";

export function GroupRankingManHinhWorkspace({
  matchId,
  contestSessionId,
  teams,
  presentationParticipantId,
  pitchTeams,
  readOnlyMonitor = false,
}: {
  matchId: string;
  contestSessionId: string;
  teams: GroupRankingMonitorTeam[];
  presentationParticipantId: string | null;
  pitchTeams: Array<{ id: string; label: string }>;
  readOnlyMonitor?: boolean;
  rehearsalRunId?: string;
}) {
  const router = useRouter();
  const focus = useLiveScreenPresentationFocus({
    contestSessionId, presentationParticipantId, focusRegistrationId: null,
    hiddenRegistrationIds: teams.filter((team) => team.emergencyHidden).map((team) => team.registrationId),
  }, readOnlyMonitor ? 2000 : 3000);
  const livePresentationParticipantId = focus.presentationParticipantId;
  const visibleTeams = useMemo(() => teams.map((team) => ({ ...team, emergencyHidden: focus.hiddenRegistrationIds.includes(team.registrationId) })), [teams, focus.hiddenRegistrationIds]);
  const [followPitchTeam, setFollowPitchTeam] = useState(true);
  const [manualViewRegistrationId, setManualViewRegistrationId] = useState<string | null>(null);

  const focusTeams = useMemo(
    () =>
      visibleTeams.map((team) => ({
        matchParticipantId: team.matchParticipantId,
        registrationId: team.registrationId,
        emergencyHidden: team.emergencyHidden,
        status: "ACTIVE" as const,
      })),
    [visibleTeams],
  );

  const pitchRegistrationId = useMemo(
    () => resolvePitchRegistrationId(focusTeams, livePresentationParticipantId),
    [focusTeams, livePresentationParticipantId],
  );

  const effectiveManualViewId = useMemo(() => {
    if (
      manualViewRegistrationId &&
      visibleTeams.some((team) => team.registrationId === manualViewRegistrationId && !team.emergencyHidden)
    ) {
      return manualViewRegistrationId;
    }
    return pitchRegistrationId;
  }, [manualViewRegistrationId, visibleTeams, pitchRegistrationId]);

  const viewRegistrationId = useMemo(
    () =>
      resolveHdViewRegistrationId({
        teams: focusTeams,
        presentationParticipantId: livePresentationParticipantId,
        followPitchTeam,
        manualViewRegistrationId: effectiveManualViewId,
      }),
    [focusTeams, livePresentationParticipantId, followPitchTeam, effectiveManualViewId],
  );

  const pitchTeamLabel =
    pitchTeams.find((team) => team.id === livePresentationParticipantId)?.label ?? "Chưa chọn";

  return (
    <>
      {readOnlyMonitor ? (
        <GroupRankingManHinhReadonlyControls
          followPitchTeam={followPitchTeam}
          pitchTeamLabel={pitchTeamLabel}
          onFollowPitchTeamChange={(value) => {
            setFollowPitchTeam(value);
            if (value && pitchRegistrationId) {
              setManualViewRegistrationId(pitchRegistrationId);
            }
          }}
        />
      ) : (
        <LivePresentationControls
          matchId={matchId}
          teams={pitchTeams}
          presentationParticipantId={livePresentationParticipantId}
          followPitchTeam={followPitchTeam}
          onFollowPitchTeamChange={(value) => {
            setFollowPitchTeam(value);
            if (value && pitchRegistrationId) {
              setManualViewRegistrationId(pitchRegistrationId);
            }
          }}
          onPitchUpdated={() => router.refresh()}
        />
      )}
      <GroupRankingScreenMonitor
        contestSessionId={contestSessionId}
        matchId={matchId}
        teams={visibleTeams}
        pitchRegistrationId={pitchRegistrationId}
        viewRegistrationId={viewRegistrationId}
        followPitchTeam={followPitchTeam}
        onManualViewRegistrationId={setManualViewRegistrationId}
        allowEmergencyHide={!readOnlyMonitor}
        monitorMode={readOnlyMonitor ? "judge-readonly" : "admin"}
      />
    </>
  );
}
