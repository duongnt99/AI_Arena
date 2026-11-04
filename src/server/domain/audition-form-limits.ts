import type { AuditionFormConfig, AuditionFormFieldKey } from "@/config/audition-content";
import { isAuditionCheckboxField } from "@/config/audition-content";
import { prisma } from "@/lib/db/prisma";

const LENGTH_CHECK_KEYS: AuditionFormFieldKey[] = [
  "submissionTitle",
  "targetUsers",
  "solutionSummary",
  "expectedImpact",
  "technicalApproach",
  "geminiUsageSummary",
  "promptingProcessSummary",
  "introVideoUrl",
  "deployedDemoUrl",
  "repositoryUrl",
];

function versionExceedsLimits(
  version: Record<string, unknown>,
  formConfig: AuditionFormConfig,
): boolean {
  for (const key of LENGTH_CHECK_KEYS) {
    if (isAuditionCheckboxField(key)) continue;
    const value = String(version[key] ?? "").trim();
    if (!value) continue;
    if (value.length > formConfig[key].maxLength) return true;
  }
  return false;
}

export async function countDraftsExceedingFormLimits(
  competitionId: string,
  formConfig: AuditionFormConfig,
): Promise<number> {
  const submissions = await prisma.submission.findMany({
    where: {
      competitionId,
      deletedAt: null,
      status: { in: ["DRAFT", "NEEDS_UPDATE"] },
      currentVersionId: { not: null },
    },
    include: { currentVersion: true },
  });

  let count = 0;
  for (const submission of submissions) {
    if (!submission.currentVersion) continue;
    if (versionExceedsLimits(submission.currentVersion, formConfig)) {
      count += 1;
    }
  }
  return count;
}
