/** Venue pitch/focus theater (HD) vs grid overview — shared by production and rehearsal venue. */
export function shouldShowVenuePitchTheater(params: {
  hasFocusTeam: boolean;
  overviewMode: boolean;
}): boolean {
  return params.hasFocusTeam && !params.overviewMode;
}

export function venueMediaRegistrationId(params: {
  focusRegistrationId: string | null | undefined;
  overviewMode: boolean;
}): string | null {
  if (!params.focusRegistrationId || params.overviewMode) return null;
  return params.focusRegistrationId;
}
