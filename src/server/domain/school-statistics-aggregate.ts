import { getInstitutionStatsKey, type ProfileInstitutionLike } from "@/server/domain/institution-display";
import { indexParticipatingInstitutions } from "@/server/domain/participating-institutions";

export type SchoolStatisticsParticipant = {
  userId: string;
  profile: ProfileInstitutionLike | null;
};

export type SchoolStatisticsRegistrationInput = {
  id: string;
  type: "INDIVIDUAL" | "TEAM";
  teamId: string | null;
  leaderUserId: string | null;
  participants: SchoolStatisticsParticipant[];
};

type StatsBucket = {
  key: string;
  institutionId: string | null;
  code: string | null;
  label: string;
  isCustom: boolean;
  memberIds: Set<string>;
  representativeTeamIds: Set<string>;
  participatingTeamIds: Set<string>;
};

export type SchoolStatisticsRow = {
  key: string;
  institutionId: string | null;
  code: string | null;
  label: string;
  isCustom: boolean;
  memberCount: number;
  representativeTeamCount: number;
  participatingTeamCount: number;
};

export type SchoolStatisticsPayload = {
  generatedAt: string;
  summary: {
    institutionCount: number;
    distinctCustomInstitutionCount: number;
    participatingInstitutionCount: number;
    teamCount: number;
    memberCount: number;
  };
  institutions: SchoolStatisticsRow[];
};

function teamKey(registration: SchoolStatisticsRegistrationInput): string {
  return registration.teamId ?? registration.id;
}

/** A canonical leader's team stays on that school. A teammate's free text does not pull the team into the unstandardized list. */
export function includeTeamInInstitutionBucket(params: {
  participantIsCustom: boolean;
  leaderIsCustom: boolean;
}): boolean {
  if (params.participantIsCustom && !params.leaderIsCustom) return false;
  return true;
}

function leaderProfile(
  registration: SchoolStatisticsRegistrationInput,
): ProfileInstitutionLike | null {
  if (!registration.leaderUserId) return null;
  const leader = registration.participants.find(
    (participant) => participant.userId === registration.leaderUserId,
  );
  return leader?.profile ?? null;
}

function upsertBucket(
  buckets: Map<string, StatsBucket>,
  profile: ProfileInstitutionLike | null,
): StatsBucket {
  const statsKey = getInstitutionStatsKey(profile);
  const existing =
    buckets.get(statsKey.key) ??
    {
      key: statsKey.key,
      institutionId: statsKey.institutionId,
      code: statsKey.code,
      label: statsKey.label,
      isCustom: statsKey.isCustom,
      memberIds: new Set<string>(),
      representativeTeamIds: new Set<string>(),
      participatingTeamIds: new Set<string>(),
    };
  buckets.set(statsKey.key, existing);
  return existing;
}

export function aggregateSchoolStatistics(
  registrations: SchoolStatisticsRegistrationInput[],
  generatedAt = new Date().toISOString(),
): SchoolStatisticsPayload {
  const buckets = new Map<string, StatsBucket>();
  const allMemberIds = new Set<string>();
  const allTeamIds = new Set<string>();
  const participatingInstitutions = indexParticipatingInstitutions(registrations).units;
  const institutionCount = participatingInstitutions.filter((unit) => unit.isCanonical).length;
  const distinctCustomInstitutionCount = participatingInstitutions.filter((unit) => !unit.isCanonical).length;

  for (const registration of registrations) {
    const currentTeamKey = teamKey(registration);
    allTeamIds.add(currentTeamKey);
    const leaderKey = getInstitutionStatsKey(leaderProfile(registration));

    for (const participant of registration.participants) {
      allMemberIds.add(participant.userId);
      const bucket = upsertBucket(buckets, participant.profile);
      bucket.memberIds.add(participant.userId);
      const participantKey = getInstitutionStatsKey(participant.profile);
      if (
        includeTeamInInstitutionBucket({
          participantIsCustom: participantKey.isCustom,
          leaderIsCustom: leaderKey.isCustom,
        })
      ) {
        bucket.participatingTeamIds.add(currentTeamKey);
      }
    }

    const representativeBucket = upsertBucket(buckets, leaderProfile(registration));
    representativeBucket.representativeTeamIds.add(currentTeamKey);
  }

  const institutions = [...buckets.values()]
    .map((bucket) => ({
      key: bucket.key,
      institutionId: bucket.institutionId,
      code: bucket.code,
      label: bucket.label,
      isCustom: bucket.isCustom,
      memberCount: bucket.memberIds.size,
      representativeTeamCount: bucket.representativeTeamIds.size,
      participatingTeamCount: bucket.participatingTeamIds.size,
    }))
    .sort(
      (a, b) =>
        b.memberCount - a.memberCount ||
        b.representativeTeamCount - a.representativeTeamCount ||
        a.label.localeCompare(b.label, "vi"),
    );

  return {
    generatedAt,
    summary: {
      institutionCount,
      distinctCustomInstitutionCount,
      participatingInstitutionCount: participatingInstitutions.length,
      teamCount: allTeamIds.size,
      memberCount: allMemberIds.size,
    },
    institutions,
  };
}
