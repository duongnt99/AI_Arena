export type GroupRankingFocusTeam = {
  matchParticipantId: string;
  registrationId: string;
  emergencyHidden?: boolean;
  status?: string;
};

export function isVisibleFocusTeam(team: GroupRankingFocusTeam) {
  return !team.emergencyHidden;
}

export function resolvePitchRegistrationId(
  teams: GroupRankingFocusTeam[],
  presentationParticipantId: string | null,
): string | null {
  const visible = teams.filter(isVisibleFocusTeam);
  if (presentationParticipantId) {
    const pitched = teams.find((team) => team.matchParticipantId === presentationParticipantId);
    if (pitched && isVisibleFocusTeam(pitched)) {
      return pitched.registrationId;
    }
  }
  const activeVisible =
    visible.filter((team) => team.status === undefined || team.status === "ACTIVE")[0] ?? visible[0];
  return activeVisible?.registrationId ?? teams[0]?.registrationId ?? null;
}

export function resolveHdViewRegistrationId(params: {
  teams: GroupRankingFocusTeam[];
  presentationParticipantId: string | null;
  followPitchTeam: boolean;
  manualViewRegistrationId: string | null;
}): string | null {
  const pitchRegistrationId = resolvePitchRegistrationId(params.teams, params.presentationParticipantId);
  if (params.followPitchTeam) {
    return pitchRegistrationId;
  }
  if (
    params.manualViewRegistrationId &&
    params.teams.some(
      (team) => team.registrationId === params.manualViewRegistrationId && isVisibleFocusTeam(team),
    )
  ) {
    return params.manualViewRegistrationId;
  }
  return pitchRegistrationId;
}
