import { prisma } from "@/lib/db/prisma";
import type { CompetitionSettings } from "@/config/competition-settings";
import {
  buildSubmissionDeadlineView,
  type SubmissionDeadlineView,
} from "@/server/domain/submission-deadline";

export async function findLatestSubmissionDeadlineOverride(params: {
  submissionId?: string | null;
  registrationId?: string | null;
}) {
  const or: Array<{ submissionId: string } | { registrationId: string }> = [];
  if (params.submissionId) or.push({ submissionId: params.submissionId });
  if (params.registrationId) or.push({ registrationId: params.registrationId });
  if (or.length === 0) return null;
  return prisma.deadlineOverride.findFirst({
    where: { kind: "submission", OR: or },
    orderBy: { createdAt: "desc" },
  });
}

export function buildSubmissionDeadlineViewFromSettings(
  settings: Pick<
    CompetitionSettings,
    "submissionOpenAt" | "submissionCloseAt" | "submissionEnabled"
  >,
  override: { newDeadline: Date } | null,
  now: Date = new Date(),
): SubmissionDeadlineView {
  return buildSubmissionDeadlineView({
    now,
    settings: {
      submissionOpenAt: settings.submissionOpenAt,
      submissionCloseAt: settings.submissionCloseAt,
      submissionEnabled: settings.submissionEnabled,
    },
    override: override ? { newDeadline: override.newDeadline } : null,
  });
}

export async function getSubmissionDeadlineViewForSubmission(params: {
  settings: Pick<
    CompetitionSettings,
    "submissionOpenAt" | "submissionCloseAt" | "submissionEnabled"
  >;
  submissionId: string;
  registrationId: string;
  now?: Date;
}): Promise<SubmissionDeadlineView> {
  const override = await findLatestSubmissionDeadlineOverride({
    submissionId: params.submissionId,
    registrationId: params.registrationId,
  });
  return buildSubmissionDeadlineViewFromSettings(params.settings, override, params.now);
}

export async function listSubmissionDeadlineAuditLogs(competitionId: string, limit = 8) {
  return prisma.auditLog.findMany({
    where: {
      competitionId,
      action: {
        in: [
          "competition.submission_deadline.update",
          "submission.deadline.override.grant",
          "submission.deadline.override.revoke",
        ],
      },
    },
    orderBy: { createdAt: "desc" },
    take: limit,
    include: {
      actor: { select: { email: true, name: true } },
    },
  });
}
