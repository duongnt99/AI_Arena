import { prisma } from "@/lib/db/prisma";
import type { GroupRankingMonitorTeam } from "@/components/live/group-ranking-screen-monitor";

const registrationInclude = {
  owner: { include: { profile: true } },
  team: {
    include: {
      members: {
        where: { status: "ACCEPTED" as const },
        include: { user: { include: { profile: true } } },
        orderBy: { createdAt: "asc" as const },
      },
    },
  },
} as const;

function participantName(user: { name: string | null; email: string; profile: { fullName: string } | null }) {
  return user.profile?.fullName || user.name || user.email;
}

export async function getGroupRankingMonitorTeams(matchId: string): Promise<{
  contestSessionId: string;
  matchId: string;
  teams: GroupRankingMonitorTeam[];
}> {
  const match = await prisma.match.findUniqueOrThrow({
    where: { id: matchId },
    include: {
      participants: {
        orderBy: { displayOrder: "asc" },
        include: { finalist: { include: { registration: { include: registrationInclude } } } },
      },
    },
  });
  if (match.format !== "GROUP_RANKING") {
    throw new Error("Phiên không phải GROUP_RANKING.");
  }
  const teams: GroupRankingMonitorTeam[] = match.participants
    .filter((participant) => participant.status === "ACTIVE")
    .map((participant) => {
      const registration = participant.finalist.registration;
      const preferred = registration.team
        ? registration.team.members.find((member) => member.userId === registration.team?.leaderUserId)?.user
          ?? registration.team.members[0]?.user
          ?? registration.owner
        : registration.owner;
      return {
        matchParticipantId: participant.id,
        registrationId: registration.id,
        competitorName: participant.finalist.displayName,
        preferredParticipantId: preferred.id,
        preferredParticipantName: participantName(preferred),
        emergencyHidden: participant.screenShareEmergencyHidden,
        label: `#${participant.displayOrder + 1}`,
      };
    });
  return { contestSessionId: match.id, matchId: match.id, teams };
}
