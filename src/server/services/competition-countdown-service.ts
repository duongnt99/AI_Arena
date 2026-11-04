import { prisma } from "@/lib/db/prisma";
import { getProductionCompetition } from "@/server/services/competition-service";
import {
  resolveCompetitionCountdownModel,
  type CompetitionCountdownModel,
} from "@/server/domain/competition-countdown";
import { findLatestSubmissionDeadlineOverride } from "@/server/services/submission-deadline-service";

export async function getPublicCompetitionCountdown(): Promise<CompetitionCountdownModel | null> {
  const competition = await getProductionCompetition();
  if (!competition) return null;
  return resolveCompetitionCountdownModel({
    now: new Date(),
    settings: {
      submissionOpenAt: competition.settings.submissionOpenAt,
      submissionCloseAt: competition.settings.submissionCloseAt,
      submissionEnabled: competition.settings.submissionEnabled,
      eventDate: competition.settings.eventDate,
    },
    override: null,
    audience: "public",
  });
}

export async function getParticipantCompetitionCountdown(
  userId: string,
): Promise<CompetitionCountdownModel | null> {
  const competition = await getProductionCompetition();
  if (!competition) return null;

  const registration = await prisma.registration.findFirst({
    where: {
      competitionId: competition.id,
      deletedAt: null,
      OR: [{ ownerUserId: userId }, { team: { members: { some: { userId } } } }],
    },
    select: {
      id: true,
      submissions: {
        where: { deletedAt: null },
        select: { id: true, status: true },
        orderBy: { createdAt: "desc" },
        take: 1,
      },
    },
  });

  const submission = registration?.submissions[0] ?? null;
  const override =
    submission && registration
      ? await findLatestSubmissionDeadlineOverride({
          submissionId: submission.id,
          registrationId: registration.id,
        })
      : null;

  return resolveCompetitionCountdownModel({
    now: new Date(),
    settings: {
      submissionOpenAt: competition.settings.submissionOpenAt,
      submissionCloseAt: competition.settings.submissionCloseAt,
      submissionEnabled: competition.settings.submissionEnabled,
      eventDate: competition.settings.eventDate,
    },
    override: override ? { newDeadline: override.newDeadline } : null,
    audience: "participant",
    submissionStatus: submission?.status ?? null,
  });
}
