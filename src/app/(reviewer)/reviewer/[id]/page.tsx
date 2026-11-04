import { requireAnyRole } from "@/lib/auth/guards";
import { prisma } from "@/lib/db/prisma";
import { notFound } from "next/navigation";
import { AuditionChallengeCard } from "@/components/audition/audition-challenge-card";
import { ReviewForm } from "@/components/scoring/review-form";
import { SubmissionContentPanel } from "@/components/scoring/submission-content-panel";
import { resolveAuditionContentSnapshot } from "@/config/audition-content";
import { parseCompetitionSettings } from "@/config/competition-settings";
import { resolveSubmissionAssetViews } from "@/lib/submission-assets";
import { buildSubmissionContentView } from "@/lib/submission-content";
import { toAuditionSubmissionCode, neutralAttachmentFilename } from "@/server/domain/audition-submission-code";
import {
  canStartResubmit,
  getActiveDraftReview,
  getLatestSubmittedReview,
  resolveReviewSubmissionLimit,
} from "@/server/domain/review-scoring";
import { loadReviewerAssignmentDetail } from "@/server/services/reviewer-blind-view";
import { auditionScoringClosedMessage } from "@/server/domain/audition-eligibility";
import { coerceReviewOverallComment, isCorruptedOverallComment } from "@/server/domain/reviewer-comment";
import { ReviewerCalibrationComparePanel } from "@/components/reviewer/reviewer-calibration-compare-panel";

function mapReviewValues(
  review: {
    overallComment: string;
    totalNormalized: { toString(): string };
    submittedAt: Date | null;
    items: Array<{ criterionId: string; rawScore: { toString(): string }; comment: string }>;
  } | null,
) {
  if (!review) return null;
  return {
    overallComment: coerceReviewOverallComment(review.overallComment),
    totalNormalized: review.totalNormalized.toString(),
    submittedAt: review.submittedAt?.toISOString() ?? null,
    items: review.items.map((item) => ({
      criterionId: item.criterionId,
      rawScore: item.rawScore.toString(),
      comment: item.comment,
    })),
  };
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyRole(["REVIEWER", "ADMIN", "SUPER_ADMIN"]);
  const { id } = await params;
  const isReviewerOnly =
    user.roles.includes("REVIEWER") && !user.roles.some((r) => r === "ADMIN" || r === "SUPER_ADMIN");

  if (isReviewerOnly) {
    const blind = await loadReviewerAssignmentDetail({ assignmentId: id, reviewerId: user.id });
    return (
      <div className="mx-auto max-w-3xl p-6">
        <h1 className="display text-3xl">Chấm Audition</h1>
        <p className="mt-2 font-mono text-sm text-slate-600">{blind.anonymousCode}</p>
        <details className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
          <summary className="cursor-pointer font-semibold text-slate-900">Xem đề thi</summary>
          <div className="mt-4">
            <AuditionChallengeCard challenge={blind.challenge} compact />
          </div>
        </details>
        <div className="mt-4">
          <SubmissionContentPanel
            fields={blind.content.fields}
            links={blind.content.links}
            flags={blind.content.flags}
            assets={blind.content.assets}
          />
        </div>
        <ReviewerCalibrationComparePanel calibration={blind.calibration} />
        <div className="mt-6">
          <ReviewForm
            key={`${blind.assignmentId}-${blind.activeDraft?.attemptNumber ?? blind.latestSubmitted?.attemptNumber ?? 0}-${blind.mode}`}
            assignmentId={blind.assignmentId}
            mode={blind.mode as "readonly" | "edit"}
            submittedAttemptCount={blind.submittedAttemptCount}
            submissionLimit={blind.submissionLimit}
            canResubmit={blind.canResubmit}
            requireComment={blind.requireComment}
            scoringClosed={blind.scoringClosed}
            initialReview={mapReviewValues(blind.activeDraft ?? blind.latestSubmitted)}
            latestSubmittedReview={mapReviewValues(blind.latestSubmitted)}
            overallCommentImportCorrupted={Boolean(
              blind.activeDraft && isCorruptedOverallComment(blind.activeDraft.overallComment),
            )}
            criteria={blind.criteria}
          />
        </div>
      </div>
    );
  }

  const assignment = await prisma.reviewAssignment.findUnique({
    where: { id },
    include: {
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      submissionVersion: true,
      submission: { include: { registration: true } },
      competition: true,
      reviews: {
        include: { items: true },
        orderBy: { attemptNumber: "asc" },
      },
    },
  });
  if (!assignment) notFound();

  const settings = parseCompetitionSettings(assignment.competition.settings);
  const submissionLimit = resolveReviewSubmissionLimit(
    assignment.submission.reviewSubmissionLimit,
    settings.reviewSubmissionLimit,
  );
  const activeDraft = getActiveDraftReview(assignment.reviews);
  const latestSubmitted = getLatestSubmittedReview(assignment.reviews);
  const scoringClosed = Boolean(auditionScoringClosedMessage(settings.reviewEnabled));
  const mode =
    scoringClosed || assignment.status === "LOCKED" || (assignment.status === "SUBMITTED" && !activeDraft)
      ? "readonly"
      : "edit";
  const canResubmit =
    !scoringClosed && mode === "readonly" && canStartResubmit(assignment.submittedAttemptCount, submissionLimit);

  const auditionSnapshot = resolveAuditionContentSnapshot(
    settings.auditionContent,
    assignment.submissionVersion.auditionContentRevision,
  );
  const content = buildSubmissionContentView(
    assignment.submissionVersion,
    auditionSnapshot.form,
  );
  const anonymousCode = toAuditionSubmissionCode(assignment.submission.id);
  const assets = await resolveSubmissionAssetViews(content.assetRefs, {
    downloadFilename: (index, originalFilename) =>
      neutralAttachmentFilename(anonymousCode, index, originalFilename),
  });
  const challenge = auditionSnapshot.challenge;

  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="display text-3xl">Chấm Audition (admin)</h1>
      <p className="mt-2 text-sm text-slate-600">
        {anonymousCode} · {assignment.submission.registration.code}
      </p>
      <details className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
        <summary className="cursor-pointer font-semibold text-slate-900">Xem đề thi</summary>
        <div className="mt-4">
          <AuditionChallengeCard challenge={challenge} compact />
        </div>
      </details>
      <div className="mt-4">
        <SubmissionContentPanel
          fields={content.fields}
          links={content.links}
          flags={content.flags}
          assets={assets}
        />
      </div>
      <div className="mt-6">
        <ReviewForm
          key={`${assignment.id}-${activeDraft?.attemptNumber ?? latestSubmitted?.attemptNumber ?? 0}-${mode}`}
          assignmentId={assignment.id}
          mode={mode}
          submittedAttemptCount={assignment.submittedAttemptCount}
          submissionLimit={submissionLimit}
          canResubmit={canResubmit}
          requireComment={settings.requireReviewComment}
          scoringClosed={scoringClosed}
          initialReview={mapReviewValues(activeDraft ?? latestSubmitted)}
          latestSubmittedReview={mapReviewValues(latestSubmitted)}
          overallCommentImportCorrupted={Boolean(
            activeDraft && isCorruptedOverallComment(activeDraft.overallComment),
          )}
          criteria={assignment.rubric.criteria.map((c) => ({
            id: c.id,
            titleVi: c.titleVi,
            weight: c.weight.toString(),
            minScore: c.minScore.toString(),
            maxScore: c.maxScore.toString(),
            scoreStep: c.scoreStep.toString(),
          }))}
        />
      </div>
    </div>
  );
}
