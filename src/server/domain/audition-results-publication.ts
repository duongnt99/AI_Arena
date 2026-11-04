import { prisma } from "@/lib/db/prisma";
import { registrationStatusLabel } from "@/lib/status-labels";

const FINALIST_OUTCOME_STATUSES = new Set(["SELECTED", "NOT_SELECTED"]);

/** True after BTC runs publishFinalists (SelectionSnapshot.publishedAt set). */
export async function isAuditionResultsPublished(competitionId: string): Promise<boolean> {
  const published = await prisma.selectionSnapshot.count({
    where: { competitionId, publishedAt: { not: null } },
  });
  return published > 0;
}

/** Hides finalist outcome on participant UI until official Audition results publish. */
export function participantRegistrationStatusLabel(
  status: string,
  auditionResultsPublished: boolean,
): string {
  if (!auditionResultsPublished && FINALIST_OUTCOME_STATUSES.has(status)) {
    return registrationStatusLabel("UNDER_REVIEW");
  }
  return registrationStatusLabel(status);
}

const EMAIL_LIKE = /@[\w.-]+\.[A-Za-z]{2,}/;
const REVIEWER_SELF_ID = /\b(bgk|ban\s*gi[aá]m\s*kh[aả]o|reviewer|gi[aá]m\s*kh[aả]o)\s*[:：]/i;

export function detectParticipantFeedbackPublicationRisks(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const risks: string[] = [];
  if (EMAIL_LIKE.test(trimmed)) risks.push("có thể chứa email");
  if (REVIEWER_SELF_ID.test(trimmed)) risks.push("có thể chứa thông tin định danh reviewer");
  return risks;
}
