import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/guards";

async function getMatchWithParticipants(matchId: string) {
  return prisma.match.findUniqueOrThrow({
    where: { id: matchId },
    include: {
      participants: {
        include: { finalist: true },
        orderBy: { displayOrder: "asc" },
      },
    },
  });
}

export async function setPresentationParticipant(matchId: string, matchParticipantId: string | null) {
  await requirePermission("operations:control");
  const match = await getMatchWithParticipants(matchId);
  if (match.format !== "GROUP_RANKING") {
    throw new Error("Chỉ áp dụng cho phiên chung kết xếp hạng nhóm.");
  }
  if (matchParticipantId) {
    const participant = match.participants.find((item) => item.id === matchParticipantId);
    if (!participant || participant.status !== "ACTIVE") {
      throw new Error("Đội pitch không hợp lệ hoặc không còn ACTIVE.");
    }
  }
  return prisma.match.update({
    where: { id: matchId },
    data: { presentationParticipantId: matchParticipantId },
  });
}

export async function stepPresentationParticipant(matchId: string, direction: -1 | 1) {
  await requirePermission("operations:control");
  const match = await getMatchWithParticipants(matchId);
  if (match.format !== "GROUP_RANKING") {
    throw new Error("Chỉ áp dụng cho phiên chung kết xếp hạng nhóm.");
  }
  const active = match.participants.filter((item) => item.status === "ACTIVE");
  if (active.length === 0) throw new Error("Không có đội ACTIVE.");
  const currentIndex = match.presentationParticipantId
    ? active.findIndex((item) => item.id === match.presentationParticipantId)
    : -1;
  const nextIndex =
    currentIndex < 0
      ? direction > 0
        ? 0
        : active.length - 1
      : (currentIndex + direction + active.length) % active.length;
  return setPresentationParticipant(matchId, active[nextIndex]!.id);
}

export async function setScreenShareEmergencyHide(matchParticipantId: string, hidden: boolean) {
  await requirePermission("operations:control");
  const participant = await prisma.matchParticipant.findUniqueOrThrow({
    where: { id: matchParticipantId },
    include: { match: true },
  });
  if (participant.match.format !== "GROUP_RANKING") {
    throw new Error("Emergency hide chỉ áp dụng cho phiên GROUP_RANKING.");
  }
  return prisma.matchParticipant.update({
    where: { id: matchParticipantId },
    data: { screenShareEmergencyHidden: hidden },
  });
}
