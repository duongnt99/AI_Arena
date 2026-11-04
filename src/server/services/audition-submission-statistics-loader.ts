import { prisma } from "@/lib/db/prisma";
import { ADMIN_EXPORTABLE_SUBMISSION_STATUSES } from "@/server/domain/admin-submission-export";
import { AUDITION_EXCLUDED_REGISTRATION_STATUSES } from "@/server/domain/audition-eligibility";
import { requireProductionCompetition } from "@/server/services/competition-service";

export type AuditionSubmissionFact = {
  id: string;
  registrationId: string;
  status: string;
  deletedAt: Date | null;
  currentVersionId: string | null;
  registrationStatus: string;
};

export async function loadAuditionSubmissionFacts(competitionId: string): Promise<AuditionSubmissionFact[]> {
  return prisma.submission.findMany({
    where: {
      competitionId,
      deletedAt: null,
      status: { in: ADMIN_EXPORTABLE_SUBMISSION_STATUSES },
      currentVersionId: { not: null },
      registration: {
        deletedAt: null,
        status: { notIn: [...AUDITION_EXCLUDED_REGISTRATION_STATUSES] },
      },
    },
    select: {
      id: true,
      registrationId: true,
      status: true,
      deletedAt: true,
      currentVersionId: true,
      registration: { select: { status: true } },
    },
  }).then((rows) =>
    rows.map((row) => ({
      id: row.id,
      registrationId: row.registrationId,
      status: row.status,
      deletedAt: row.deletedAt,
      currentVersionId: row.currentVersionId,
      registrationStatus: row.registration.status,
    })),
  );
}

export async function loadSubmissionSubmitEventCounts(
  competitionId: string,
  submissionIds: string[],
): Promise<Map<string, number>> {
  if (submissionIds.length === 0) return new Map();

  const grouped = await prisma.auditLog.groupBy({
    by: ["entityId"],
    where: {
      competitionId,
      action: "submission.submit",
      entityType: "Submission",
      entityId: { in: submissionIds },
    },
    _count: { _all: true },
  });

  const map = new Map<string, number>();
  for (const row of grouped) {
    if (row.entityId) {
      map.set(row.entityId, row._count._all);
    }
  }
  return map;
}

export async function loadProductionAuditionSubmissionStatisticsInputs() {
  const competition = await requireProductionCompetition();
  const submissions = await loadAuditionSubmissionFacts(competition.id);
  const submitEventsBySubmissionId = await loadSubmissionSubmitEventCounts(
    competition.id,
    submissions.map((row) => row.id),
  );
  return { submissions, submitEventsBySubmissionId };
}
