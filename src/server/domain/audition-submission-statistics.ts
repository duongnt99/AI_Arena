import type { ProfileInstitutionLike } from "@/server/domain/institution-display";
import { getInstitutionStatsKey } from "@/server/domain/institution-display";
import { isAdminSubmissionExportEligible } from "@/server/domain/admin-submission-export";
import { indexParticipatingInstitutions } from "@/server/domain/participating-institutions";
import type { RegionDistribution } from "@/server/domain/region-statistics";
import type { SchoolStatisticsRegistrationDetail } from "@/server/domain/school-statistics-drilldown";
import { AUDITION_SUBMISSION_REGION_UNMAPPED_LABEL } from "@/lib/admin/audition-submission-constants";
import {
  classifyVietnamRegion,
  VIETNAM_REGION_LABEL,
  VIETNAM_REGIONS,
  type VietnamRegionClassification,
  type VietnamRegionId,
} from "@/server/domain/vietnam-region";

export { AUDITION_SUBMISSION_REGION_UNMAPPED_LABEL };

export type AuditionSubmissionSchoolRow = {
  key: string;
  institutionId: string | null;
  code: string | null;
  label: string;
  isCustom: boolean;
  region: VietnamRegionClassification;
  regionLabel: string;
  registeredTeamCount: number;
  submittedSubmissionCount: number;
  submitEventCount: number;
  submissionRatePercent: number;
};

export type AuditionSubmissionTotals = {
  registeredTeamCount: number;
  submittedSubmissionCount: number;
  submitEventCount: number;
  submissionRatePercent: number;
};

export type AuditionSubmissionSubmitEventsMeta = {
  reliable: boolean;
  message: string | null;
};

export type AuditionSubmissionStatisticsPayload = {
  regions: RegionDistribution;
  schools: AuditionSubmissionSchoolRow[];
  totals: AuditionSubmissionTotals;
  submitEvents: AuditionSubmissionSubmitEventsMeta;
};

type RegionProfile = ProfileInstitutionLike & {
  provinceOrCity?: string | null;
};

type Bucket = {
  key: string;
  institutionId: string | null;
  code: string | null;
  label: string;
  isCustom: boolean;
  region: VietnamRegionClassification;
  registeredTeamCount: number;
  submittedRegistrationIds: Set<string>;
  submitEventCount: number;
};

function leaderProfile(registration: SchoolStatisticsRegistrationDetail): RegionProfile | null {
  if (!registration.leaderUserId) return registration.participants[0]?.profile ?? null;
  return (
    registration.participants.find((participant) => participant.userId === registration.leaderUserId)?.profile ??
    null
  );
}

function regionLabel(region: VietnamRegionClassification): string {
  if (region === "UNMAPPED") return AUDITION_SUBMISSION_REGION_UNMAPPED_LABEL;
  return VIETNAM_REGION_LABEL[region];
}

function emptyRegionCounts(): Record<VietnamRegionClassification, number> {
  return { BAC: 0, TRUNG: 0, NAM: 0, UNMAPPED: 0 };
}

function toSubmissionRegionDistribution(
  counts: Record<VietnamRegionClassification, number>,
): RegionDistribution {
  const mappedTotal = VIETNAM_REGIONS.reduce((sum, region) => sum + counts[region], 0);
  const total = mappedTotal + counts.UNMAPPED;
  const slices = VIETNAM_REGIONS.map((region) => ({
    id: region as VietnamRegionId,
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

function ratePercent(submitted: number, registered: number): number {
  if (registered === 0) return 0;
  return Math.round((submitted / registered) * 1000) / 10;
}

export function aggregateAuditionSubmissionStatistics(params: {
  registrations: SchoolStatisticsRegistrationDetail[];
  submissions: Array<{
    id: string;
    registrationId: string;
    status: string;
    deletedAt: Date | null;
    currentVersionId: string | null;
    registrationStatus: string;
  }>;
  submitEventsBySubmissionId: ReadonlyMap<string, number>;
}): AuditionSubmissionStatisticsPayload {
  const participating = indexParticipatingInstitutions(params.registrations);
  const buckets = new Map<string, Bucket>();
  const submissionByRegistrationId = new Map(
    params.submissions.map((submission) => [submission.registrationId, submission]),
  );

  const upsertBucket = (profile: RegionProfile | null): Bucket => {
    const statsKey = getInstitutionStatsKey(profile);
    const leaderUnit = participating.resolve(profile);
    const region = classifyVietnamRegion({
      code: leaderUnit?.code,
      name: leaderUnit?.name,
      provinceOrCity: profile?.provinceOrCity ?? leaderUnit?.provinceOrCity,
    });
    const existing =
      buckets.get(statsKey.key) ??
      {
        key: statsKey.key,
        institutionId: statsKey.institutionId,
        code: statsKey.code,
        label: statsKey.label,
        isCustom: statsKey.isCustom,
        region,
        registeredTeamCount: 0,
        submittedRegistrationIds: new Set<string>(),
        submitEventCount: 0,
      };
    buckets.set(statsKey.key, existing);
    return existing;
  };

  for (const registration of params.registrations) {
    const leader = leaderProfile(registration);
    const bucket = upsertBucket(leader);
    bucket.registeredTeamCount += 1;

    const submission = submissionByRegistrationId.get(registration.id);
    if (
      !submission ||
      !isAdminSubmissionExportEligible({
        status: submission.status as Parameters<typeof isAdminSubmissionExportEligible>[0]["status"],
        deletedAt: submission.deletedAt,
        currentVersionId: submission.currentVersionId,
        registrationStatus: submission.registrationStatus,
      })
    ) {
      continue;
    }

    bucket.submittedRegistrationIds.add(registration.id);
    bucket.submitEventCount += params.submitEventsBySubmissionId.get(submission.id) ?? 0;
  }

  const regionCounts = emptyRegionCounts();
  let missingSubmitAudit = false;
  for (const submission of params.submissions) {
    if (
      !isAdminSubmissionExportEligible({
        status: submission.status as Parameters<typeof isAdminSubmissionExportEligible>[0]["status"],
        deletedAt: submission.deletedAt,
        currentVersionId: submission.currentVersionId,
        registrationStatus: submission.registrationStatus,
      })
    ) {
      continue;
    }
    const registration = params.registrations.find((row) => row.id === submission.registrationId);
    if (!registration) continue;
    const leader = leaderProfile(registration);
    const leaderUnit = participating.resolve(leader);
    const region = classifyVietnamRegion({
      code: leaderUnit?.code,
      name: leaderUnit?.name,
      provinceOrCity: leader?.provinceOrCity ?? leaderUnit?.provinceOrCity,
    });
    regionCounts[region] += 1;
    if ((params.submitEventsBySubmissionId.get(submission.id) ?? 0) === 0) {
      missingSubmitAudit = true;
    }
  }

  const schools: AuditionSubmissionSchoolRow[] = [...buckets.values()]
    .map((bucket) => {
      const submittedSubmissionCount = bucket.submittedRegistrationIds.size;
      return {
        key: bucket.key,
        institutionId: bucket.institutionId,
        code: bucket.code,
        label: bucket.label,
        isCustom: bucket.isCustom,
        region: bucket.region,
        regionLabel: regionLabel(bucket.region),
        registeredTeamCount: bucket.registeredTeamCount,
        submittedSubmissionCount,
        submitEventCount: bucket.submitEventCount,
        submissionRatePercent: ratePercent(submittedSubmissionCount, bucket.registeredTeamCount),
      };
    })
    .sort(
      (a, b) =>
        b.submittedSubmissionCount - a.submittedSubmissionCount ||
        b.registeredTeamCount - a.registeredTeamCount ||
        a.label.localeCompare(b.label, "vi"),
    );

  const totalsRegistered = schools.reduce((sum, row) => sum + row.registeredTeamCount, 0);
  const totalsSubmitted = schools.reduce((sum, row) => sum + row.submittedSubmissionCount, 0);
  const totalsSubmitEvents = schools.reduce((sum, row) => sum + row.submitEventCount, 0);

  const reliable = !missingSubmitAudit;
  const schoolsForDisplay = reliable
    ? schools
    : schools.map((row) => ({ ...row, submitEventCount: 0 }));

  return {
    regions: toSubmissionRegionDistribution(regionCounts),
    schools: schoolsForDisplay,
    totals: {
      registeredTeamCount: totalsRegistered,
      submittedSubmissionCount: totalsSubmitted,
      submitEventCount: reliable ? totalsSubmitEvents : 0,
      submissionRatePercent: ratePercent(totalsSubmitted, totalsRegistered),
    },
    submitEvents: {
      reliable,
      message: missingSubmitAudit
        ? "Một số bài nộp không có bản ghi audit submission.submit; cột Số lần Submit chỉ hiển thị khi đủ dữ liệu audit."
        : null,
    },
  };
}
