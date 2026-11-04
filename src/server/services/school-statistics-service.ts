import {
  aggregateSchoolStatistics,
  type SchoolStatisticsPayload,
} from "@/server/domain/school-statistics-aggregate";
import { aggregateRegionStatistics, type RegionStatistics } from "@/server/domain/region-statistics";
import {
  buildInstitutionDrillDown,
  type SchoolInstitutionDrillDown,
} from "@/server/domain/school-statistics-drilldown";
import { aggregateAuditionSubmissionStatistics } from "@/server/domain/audition-submission-statistics";
import type { AuditionSubmissionStatisticsPayload } from "@/server/domain/audition-submission-statistics";
import { loadProductionAuditionSubmissionStatisticsInputs } from "@/server/services/audition-submission-statistics-loader";
import { loadSchoolStatisticsRegistrationDetails } from "@/server/services/school-statistics-registration-loader";

export type { SchoolStatisticsPayload, SchoolStatisticsRow } from "@/server/domain/school-statistics-aggregate";
export type { RegionStatistics } from "@/server/domain/region-statistics";
export type {
  AuditionSubmissionSchoolRow,
  AuditionSubmissionStatisticsPayload,
} from "@/server/domain/audition-submission-statistics";

export type SchoolStatisticsDashboard = SchoolStatisticsPayload & {
  regions: RegionStatistics;
  auditionSubmissions: AuditionSubmissionStatisticsPayload;
};
export type { SchoolInstitutionDrillDown } from "@/server/domain/school-statistics-drilldown";

/** @deprecated Use SchoolStatisticsPayload.summary fields directly. */
export type SchoolStatisticsSummary = SchoolStatisticsPayload & {
  schoolCount: number;
  teamCount: number;
  memberCount: number;
  rows: SchoolStatisticsPayload["institutions"];
};

export async function getSchoolStatistics(): Promise<SchoolStatisticsDashboard> {
  const [details, auditionInputs] = await Promise.all([
    loadSchoolStatisticsRegistrationDetails(),
    loadProductionAuditionSubmissionStatisticsInputs(),
  ]);
  return {
    ...aggregateSchoolStatistics(details),
    regions: aggregateRegionStatistics(details),
    auditionSubmissions: aggregateAuditionSubmissionStatistics({
      registrations: details,
      submissions: auditionInputs.submissions,
      submitEventsBySubmissionId: auditionInputs.submitEventsBySubmissionId,
    }),
  };
}

export async function getSchoolStatisticsInstitutionDrillDown(
  institutionKey: string,
): Promise<SchoolInstitutionDrillDown | null> {
  const details = await loadSchoolStatisticsRegistrationDetails();
  return buildInstitutionDrillDown(details, institutionKey);
}

export function toLegacySchoolStatisticsSummary(
  payload: SchoolStatisticsPayload,
): SchoolStatisticsSummary {
  return {
    ...payload,
    schoolCount: payload.summary.institutionCount,
    teamCount: payload.summary.teamCount,
    memberCount: payload.summary.memberCount,
    rows: payload.institutions,
  };
}
