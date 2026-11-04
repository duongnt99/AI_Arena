import type { GroupRankingScreenParticipant } from "@/server/services/live-screen-service";
import type { CurrentMatchLiveScreenContext } from "@/server/services/live-screen-service";

/** Resolve the participant to show on Venue/Overlay/Stage — never fall back to another team when focus id is stale. */
export function resolveGroupRankingFocusParticipant(
  context: CurrentMatchLiveScreenContext | null | undefined,
): { registrationId: string | null; participant: GroupRankingScreenParticipant | null } {
  if (!context || context.format !== "GROUP_RANKING") {
    return { registrationId: null, participant: null };
  }
  const registrationId = context.focusRegistrationId;
  if (!registrationId) {
    return { registrationId: null, participant: null };
  }
  const participant = context.participants.find((p) => p.registrationId === registrationId) ?? null;
  return { registrationId, participant };
}
