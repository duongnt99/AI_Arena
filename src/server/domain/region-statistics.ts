import type { SchoolStatisticsRegistrationInput } from "@/server/domain/school-statistics-aggregate";
import type { ProfileInstitutionLike } from "@/server/domain/institution-display";
import { indexParticipatingInstitutions } from "@/server/domain/participating-institutions";
import {
  classifyVietnamRegion,
  VIETNAM_REGION_LABEL,
  VIETNAM_REGIONS,
  type VietnamRegionClassification,
  type VietnamRegionId,
} from "@/server/domain/vietnam-region";

export type RegionDistributionSlice = {
  id: VietnamRegionId;
  label: string;
  count: number;
  percent: number;
};

export type RegionDistribution = {
  total: number;
  mappedTotal: number;
  unmapped: number;
  slices: RegionDistributionSlice[];
};

export type RegionStatistics = {
  institutions: RegionDistribution;
  teams: RegionDistribution;
};

type RegionProfile = ProfileInstitutionLike & {
  provinceOrCity?: string | null;
};

type RegionRegistration = SchoolStatisticsRegistrationInput & {
  participants: Array<{ userId: string; profile: RegionProfile | null }>;
};

function leaderProfile(registration: RegionRegistration): RegionProfile | null {
  if (!registration.leaderUserId) return registration.participants[0]?.profile ?? null;
  return (
    registration.participants.find((participant) => participant.userId === registration.leaderUserId)?.profile ??
    null
  );
}

function emptyCounts(): Record<VietnamRegionClassification, number> {
  return { BAC: 0, TRUNG: 0, NAM: 0, UNMAPPED: 0 };
}

function toDistribution(counts: Record<VietnamRegionClassification, number>): RegionDistribution {
  const mappedTotal = VIETNAM_REGIONS.reduce((sum, region) => sum + counts[region], 0);
  const total = mappedTotal + counts.UNMAPPED;
  const slices = VIETNAM_REGIONS.map((region) => ({
    id: region,
    label: VIETNAM_REGION_LABEL[region],
    count: counts[region],
    percent: total === 0 ? 0 : Math.round((counts[region] / total) * 1000) / 10,
  }));
  return {
    total,
    mappedTotal,
    unmapped: counts.UNMAPPED,
    slices,
  };
}

export function aggregateRegionStatistics(registrations: RegionRegistration[]): RegionStatistics {
  const participating = indexParticipatingInstitutions(registrations);
  const teamCounts = emptyCounts();

  for (const registration of registrations) {
    const leader = leaderProfile(registration);
    const leaderUnit = participating.resolve(leader);
    const teamRegion = classifyVietnamRegion({
      code: leaderUnit?.code,
      name: leaderUnit?.name,
      provinceOrCity: leader?.provinceOrCity ?? leaderUnit?.provinceOrCity,
    });
    teamCounts[teamRegion] += 1;
  }

  const institutionCounts = emptyCounts();
  for (const unit of participating.units) {
    if (!unit.isCanonical) continue;
    institutionCounts[classifyVietnamRegion(unit)] += 1;
  }

  return {
    institutions: toDistribution(institutionCounts),
    teams: toDistribution(teamCounts),
  };
}
