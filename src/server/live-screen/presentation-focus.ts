import { prisma } from "@/lib/db/prisma";
import { resolvePitchRegistrationId } from "@/server/domain/group-ranking-screen-focus";
import type { LiveScreenPresentationFocus } from "@/lib/live-screen-focus-client";

// Read-only, scoped by the actual match ID (production/rehearsal never share it).
export async function readLiveScreenPresentationFocus(contestSessionId: string): Promise<LiveScreenPresentationFocus | null> {
  const match = await prisma.match.findUnique({
    where: { id: contestSessionId },
    select: {
      format: true, presentationParticipantId: true,
      participants: {
        where: { status: "ACTIVE" }, orderBy: { displayOrder: "asc" },
        select: { id: true, screenShareEmergencyHidden: true, finalist: { select: { registration: { select: { id: true } } } } },
      },
    },
  });
  if (!match || match.format !== "GROUP_RANKING") return null;
  const visible = match.participants.filter((participant) => !participant.screenShareEmergencyHidden);
  return {
    contestSessionId, presentationParticipantId: match.presentationParticipantId,
    focusRegistrationId: resolvePitchRegistrationId(visible.map((participant) => ({
      matchParticipantId: participant.id, registrationId: participant.finalist.registration.id, status: "ACTIVE",
    })), match.presentationParticipantId),
    hiddenRegistrationIds: match.participants.filter((participant) => participant.screenShareEmergencyHidden).map((participant) => participant.finalist.registration.id),
  };
}
