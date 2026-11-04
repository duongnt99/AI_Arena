import { getInstitutionStatsKey } from "@/server/domain/institution-display";
import {
  aggregateSchoolStatistics,
  includeTeamInInstitutionBucket,
  type SchoolStatisticsParticipant,
  type SchoolStatisticsRegistrationInput,
  type SchoolStatisticsRow,
} from "@/server/domain/school-statistics-aggregate";

export type SchoolStatisticsRegistrationDetail = SchoolStatisticsRegistrationInput & {
  code: string;
  status: string;
  teamName: string;
  leaderName: string;
};

export type SchoolStatisticsTeamRow = {
  registrationId: string;
  code: string;
  teamName: string;
  leaderName: string;
  memberCount: number;
  status: string;
  membersFromInstitution: number;
};

export type SchoolInstitutionDrillDown = {
  institution: SchoolStatisticsRow;
  representativeTeams: SchoolStatisticsTeamRow[];
  participatingTeams: SchoolStatisticsTeamRow[];
};

function teamKey(registration: SchoolStatisticsRegistrationInput): string {
  return registration.teamId ?? registration.id;
}

function membersFromInstitution(
  participants: SchoolStatisticsParticipant[],
  institutionKey: string,
): number {
  let count = 0;
  for (const participant of participants) {
    if (getInstitutionStatsKey(participant.profile).key === institutionKey) {
      count += 1;
    }
  }
  return count;
}

function toTeamRow(
  registration: SchoolStatisticsRegistrationDetail,
  institutionKey: string,
): SchoolStatisticsTeamRow {
  return {
    registrationId: registration.id,
    code: registration.code,
    teamName: registration.teamName,
    leaderName: registration.leaderName,
    memberCount: registration.participants.length,
    status: registration.status,
    membersFromInstitution: membersFromInstitution(registration.participants, institutionKey),
  };
}

function sortTeamRows(rows: SchoolStatisticsTeamRow[]): SchoolStatisticsTeamRow[] {
  return [...rows].sort(
    (a, b) => a.code.localeCompare(b.code, "vi") || a.teamName.localeCompare(b.teamName, "vi"),
  );
}

/**
 * Lists representative and participating teams for one institution bucket.
 * Uses the same bucketing rules as aggregateSchoolStatistics().
 */
export function buildInstitutionDrillDown(
  registrations: SchoolStatisticsRegistrationDetail[],
  institutionKey: string,
): SchoolInstitutionDrillDown | null {
  const aggregate = aggregateSchoolStatistics(registrations);
  const institution = aggregate.institutions.find((row) => row.key === institutionKey);
  if (!institution) {
    return null;
  }

  const representativeTeamKeys = new Set<string>();
  const participatingTeamKeys = new Set<string>();
  const registrationByTeamKey = new Map<string, SchoolStatisticsRegistrationDetail>();

  for (const registration of registrations) {
    const currentTeamKey = teamKey(registration);
    registrationByTeamKey.set(currentTeamKey, registration);

    const leader = registration.participants.find(
      (participant) => participant.userId === registration.leaderUserId,
    );
    const leaderStatsKey = getInstitutionStatsKey(leader?.profile ?? null);

    for (const participant of registration.participants) {
      const participantStatsKey = getInstitutionStatsKey(participant.profile);
      if (
        participantStatsKey.key === institutionKey &&
        includeTeamInInstitutionBucket({
          participantIsCustom: participantStatsKey.isCustom,
          leaderIsCustom: leaderStatsKey.isCustom,
        })
      ) {
        participatingTeamKeys.add(currentTeamKey);
      }
    }

    const leaderKey = leaderStatsKey.key;
    if (leaderKey === institutionKey) {
      representativeTeamKeys.add(currentTeamKey);
    }
  }

  const representativeTeams = sortTeamRows(
    [...representativeTeamKeys].map((key) => {
      const registration = registrationByTeamKey.get(key);
      if (!registration) {
        throw new Error(`Missing registration for representative team key ${key}`);
      }
      return toTeamRow(registration, institutionKey);
    }),
  );

  const participatingTeams = sortTeamRows(
    [...participatingTeamKeys].map((key) => {
      const registration = registrationByTeamKey.get(key);
      if (!registration) {
        throw new Error(`Missing registration for participating team key ${key}`);
      }
      return toTeamRow(registration, institutionKey);
    }),
  );

  return {
    institution,
    representativeTeams,
    participatingTeams,
  };
}
