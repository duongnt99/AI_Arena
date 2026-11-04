import { prisma } from "@/lib/db/prisma";
import { isRegistrationCountedInStatistics } from "@/server/domain/registration-statistics";
import type { SchoolStatisticsRegistrationDetail } from "@/server/domain/school-statistics-drilldown";
import { requireProductionCompetition } from "@/server/services/competition-service";

function participantDisplayName(user: {
  name: string | null;
  profile: { fullName: string | null } | null;
}): string {
  return user.profile?.fullName?.trim() || user.name?.trim() || "—";
}

export async function loadSchoolStatisticsRegistrationDetails(): Promise<
  SchoolStatisticsRegistrationDetail[]
> {
  const competition = await requireProductionCompetition();
  const registrations = await prisma.registration.findMany({
    where: {
      competitionId: competition.id,
      deletedAt: null,
    },
    select: {
      id: true,
      type: true,
      status: true,
      code: true,
      ownerUserId: true,
      teamId: true,
      owner: {
        select: {
          id: true,
          name: true,
          profile: {
            select: {
              fullName: true,
              institution: true,
              institutionId: true,
              customInstitutionName: true,
              provinceOrCity: true,
              institutionRef: { select: { code: true, name: true } },
            },
          },
        },
      },
      team: {
        select: {
          id: true,
          teamName: true,
          leaderUserId: true,
          members: {
            where: { status: "ACCEPTED" },
            select: {
              user: {
                select: {
                  id: true,
                  name: true,
                  profile: {
                    select: {
                      fullName: true,
                      institution: true,
                      institutionId: true,
                      customInstitutionName: true,
                      provinceOrCity: true,
              institutionRef: { select: { code: true, name: true } },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const counted = registrations.filter((registration) =>
    isRegistrationCountedInStatistics(registration.status),
  );

  return counted.map((registration) => {
    const participants =
      registration.type === "INDIVIDUAL"
        ? [{ userId: registration.owner.id, profile: registration.owner.profile }]
        : (registration.team?.members ?? []).map((member) => ({
            userId: member.user.id,
            profile: member.user.profile,
          }));

    if (
      registration.type === "TEAM" &&
      !participants.some((participant) => participant.userId === registration.ownerUserId)
    ) {
      participants.push({
        userId: registration.owner.id,
        profile: registration.owner.profile,
      });
    }

    const leaderUserId =
      registration.type === "TEAM"
        ? registration.team?.leaderUserId ?? registration.ownerUserId
        : registration.ownerUserId;

    const leaderUser =
      registration.type === "TEAM"
        ? registration.team?.members.find((member) => member.user.id === leaderUserId)?.user ??
          registration.owner
        : registration.owner;

    const teamName =
      registration.type === "TEAM" && registration.team?.teamName
        ? registration.team.teamName
        : participantDisplayName(registration.owner);

    return {
      id: registration.id,
      type: registration.type,
      teamId: registration.team?.id ?? null,
      leaderUserId,
      participants,
      code: registration.code,
      status: registration.status,
      teamName,
      leaderName: participantDisplayName(leaderUser),
    };
  });
}
