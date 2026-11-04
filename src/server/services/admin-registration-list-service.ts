import { defaultTeamSizeSettings } from "@/config/team-size";
import { prisma } from "@/lib/db/prisma";
import { TeamMemberStatus, type Prisma } from "@prisma/client";
import { getRegistrationMissingProfileInfo } from "@/server/domain/registration-missing-info";
import { getProfileInstitutionDisplay, teamLeaderProfile } from "@/server/domain/institution-display";
import {
  getRegistrationTeamRosterInfo,
  teamRosterShortageSummary,
  type RegistrationTeamRosterInfo,
} from "@/server/domain/registration-team-roster";
import { paginateAdminRegistrationList } from "@/server/domain/admin-registration-pagination";
import { matchesMemberCountFilter } from "@/server/services/admin-registration-roster-summary";

export const ADMIN_REGISTRATIONS_PAGE_SIZE = 20;

export type AdminRegistrationListItem = {
  id: string;
  code: string;
  status: string;
  type: string;
  ownerName: string;
  ownerEmail: string;
  teamName: string | null;
  institutionLabel: string;
  institutionNormalized: boolean;
  missingInfo: ReturnType<typeof getRegistrationMissingProfileInfo>;
  roster: RegistrationTeamRosterInfo;
  rosterShortageSummary: string | null;
  pendingInvitationCount: number;
  isLegacyIndividual: boolean;
};

const registrationInclude = {
  owner: {
    include: {
      profile: {
        include: { institutionRef: { select: { code: true, name: true } } },
      },
    },
  },
  team: {
    include: {
      members: {
        include: {
          user: {
            include: {
              profile: {
                include: { institutionRef: { select: { code: true, name: true } } },
              },
            },
          },
        },
      },
      invitations: { select: { status: true, expiresAt: true } },
    },
  },
} as const;

function userTextSearchRelation(term: string) {
  return {
    OR: [
      { email: { contains: term, mode: "insensitive" as const } },
      { name: { contains: term, mode: "insensitive" as const } },
      {
        profile: {
          fullName: { contains: term, mode: "insensitive" as const },
        },
      },
    ],
  };
}

export function buildAdminRegistrationSearchWhere(q?: string): Prisma.RegistrationWhereInput {
  const term = q?.trim();
  if (!term) return {};
  return {
    OR: [
      { code: { contains: term, mode: "insensitive" } },
      { owner: userTextSearchRelation(term) },
      { team: { teamName: { contains: term, mode: "insensitive" } } },
      {
        team: {
          members: {
            some: {
              status: TeamMemberStatus.ACCEPTED,
              user: userTextSearchRelation(term),
            },
          },
        },
      },
    ],
  };
}

export function adminRegistrationNeedsInMemoryFilter(params: {
  profileFilter?: string;
  memberCountFilter?: string;
  typeFilter?: string;
}): boolean {
  return Boolean(
    (params.profileFilter && params.profileFilter !== "all") ||
      (params.memberCountFilter && params.memberCountFilter !== "all") ||
      (params.typeFilter && params.typeFilter !== "all"),
  );
}

export function filterAdminRegistrationListItems(
  items: AdminRegistrationListItem[],
  params: {
    profileFilter?: "all" | "complete" | "incomplete";
    memberCountFilter?: string;
    typeFilter?: string;
  },
): AdminRegistrationListItem[] {
  return items.filter((item) => {
    if (params.profileFilter === "complete" && !item.missingInfo.isComplete) {
      return false;
    }
    if (params.profileFilter === "incomplete" && item.missingInfo.isComplete) {
      return false;
    }
    if (params.typeFilter === "TEAM" && item.type !== "TEAM") {
      return false;
    }
    if (params.typeFilter === "INDIVIDUAL" && item.type !== "INDIVIDUAL") {
      return false;
    }
    return matchesMemberCountFilter(
      item.roster.acceptedMemberCount,
      item.type,
      params.memberCountFilter,
    );
  });
}

export async function listAdminRegistrations(params: {
  q?: string;
  page: number;
  take: number;
  profileFilter?: "all" | "complete" | "incomplete";
  memberCountFilter?: string;
  typeFilter?: string;
}) {
  const where: Prisma.RegistrationWhereInput = {
    deletedAt: null,
    ...buildAdminRegistrationSearchWhere(params.q),
  };

  const needsInMemoryFilter = adminRegistrationNeedsInMemoryFilter(params);

  if (!needsInMemoryFilter) {
    const [items, total] = await Promise.all([
      prisma.registration.findMany({
        where,
        include: registrationInclude,
        orderBy: { createdAt: "desc" },
        skip: (params.page - 1) * params.take,
        take: params.take,
      }),
      prisma.registration.count({ where }),
    ]);
    return {
      total,
      items: items.map(mapRegistrationListItem),
    };
  }

  const allItems = await prisma.registration.findMany({
    where,
    include: registrationInclude,
    orderBy: { createdAt: "desc" },
  });
  const filtered = filterAdminRegistrationListItems(
    allItems.map(mapRegistrationListItem),
    params,
  );

  return paginateAdminRegistrationList(filtered, params.page, params.take);
}

function mapRegistrationListItem(item: {
  id: string;
  code: string;
  status: string;
  type: string;
  ownerUserId: string;
  owner: {
    email: string;
    name: string | null;
    profile: {
      fullName: string;
      institution: string | null;
      institutionId: string | null;
      customInstitutionName: string | null;
      facultyOrDepartment: string | null;
      major: string | null;
      studentId: string | null;
      phoneNumber: string | null;
      academicYear: string | null;
      provinceOrCity: string | null;
      shortBio: string | null;
      institutionRef: { code: string; name: string } | null;
    } | null;
  };
  team: {
    teamName: string;
    leaderUserId: string;
    invitations: Array<{ status: string; expiresAt: Date }>;
    members: Array<{
      status: string;
      user: {
        id: string;
        email: string;
        name: string | null;
        profile: {
          fullName: string;
          institution: string | null;
          institutionId: string | null;
          customInstitutionName: string | null;
          facultyOrDepartment: string | null;
          major: string | null;
          studentId: string | null;
          phoneNumber: string | null;
          academicYear: string | null;
          provinceOrCity: string | null;
          shortBio: string | null;
          institutionRef: { code: string; name: string } | null;
        } | null;
      };
    }>;
  } | null;
}): AdminRegistrationListItem {
  const institution = getProfileInstitutionDisplay(
    teamLeaderProfile({
      type: item.type,
      ownerProfile: item.owner.profile,
      leaderUserId: item.team?.leaderUserId,
      members: item.team?.members.map((member) => ({
        userId: member.user.id,
        profile: member.user.profile,
      })),
    }),
  );
  const teamSettings = defaultTeamSizeSettings();
  const pendingInvitationCount =
    item.team?.invitations.filter(
      (invite) => invite.status === "PENDING" && invite.expiresAt.getTime() > Date.now(),
    ).length ?? 0;
  const roster = getRegistrationTeamRosterInfo({
    type: item.type,
    team: item.team,
    pendingInvitationCount,
    settings: teamSettings,
  });
  const missingInfo = getRegistrationMissingProfileInfo({
    type: item.type,
    ownerUserId: item.ownerUserId,
    owner: {
      id: item.ownerUserId,
      email: item.owner.email,
      name: item.owner.name,
      profile: item.owner.profile,
    },
    team: item.team
      ? {
          members: item.team.members.map((member) => ({
            status: member.status,
            user: {
              id: member.user.id,
              email: member.user.email,
              name: member.user.name,
              profile: member.user.profile,
            },
          })),
        }
      : null,
  });

  return {
    id: item.id,
    code: item.code,
    status: item.status,
    type: item.type,
    ownerName: item.owner.profile?.fullName || item.owner.name || item.owner.email,
    ownerEmail: item.owner.email,
    teamName: item.team?.teamName ?? null,
    institutionLabel: institution.label,
    institutionNormalized: institution.isNormalized,
    missingInfo,
    roster,
    rosterShortageSummary: teamRosterShortageSummary(roster, teamSettings),
    pendingInvitationCount,
    isLegacyIndividual: item.type === "INDIVIDUAL",
  };
}
