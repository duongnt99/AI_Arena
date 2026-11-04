import type { LiveScreenPresentationFocus } from "@/lib/live-screen-focus-client";
import type { CurrentMatchLiveScreenContext } from "@/server/services/live-screen-service";

export function applyLiveScreenFocus(context: CurrentMatchLiveScreenContext | null, focus: LiveScreenPresentationFocus) {
  if (!context || context.format !== "GROUP_RANKING" || context.contestSessionId !== focus.contestSessionId) return context;
  return {
    ...context,
    presentationParticipantId: focus.presentationParticipantId,
    focusRegistrationId: focus.focusRegistrationId,
    participants: context.participants.filter((participant) => !focus.hiddenRegistrationIds.includes(participant.registrationId)),
  };
}
