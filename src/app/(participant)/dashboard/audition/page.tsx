import { getPublishedAuditionFormConfig } from "@/config/audition-content";
import { requireUser } from "@/lib/auth/guards";
import { getOrCreateAudition } from "@/server/services/submission-service";
import { getSubmissionDeadlineViewForSubmission } from "@/server/services/submission-deadline-service";
import { AuditionForm } from "@/components/forms/audition-form";
import { ParticipantAuditionResultsCard } from "@/components/participant/participant-audition-results-card";
import { loadParticipantAuditionResults } from "@/server/services/participant-audition-results-service";

export default async function Page() {
  const user = await requireUser();
  let payload: Awaited<ReturnType<typeof getOrCreateAudition>> | null = null;
  let errorMessage: string | null = null;
  try {
    payload = await getOrCreateAudition(user.id);
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : "Không mở được form nộp bài.";
  }
  if (!payload) {
    return (
      <div>
        <h1 className="display text-3xl">Bài Audition</h1>
        <p className="mt-4">{errorMessage}</p>
      </div>
    );
  }
  const { competition, registration, submission } = payload;
  const version = submission.currentVersion;
  const deadlineView = await getSubmissionDeadlineViewForSubmission({
    settings: competition.settings,
    submissionId: submission.id,
    registrationId: registration.id,
  });
  const auditionContent = competition.settings.auditionContent;
  const auditionResults = await loadParticipantAuditionResults({
    userId: user.id,
    competitionId: competition.id,
    finalistPublicationEnabled: competition.settings.finalistPublicationEnabled,
  });
  return (
    <div>
      <h1 className="display text-3xl">Bài Audition</h1>
      {auditionResults ? <ParticipantAuditionResultsCard results={auditionResults} /> : null}
      <p className="mt-2 text-sm text-slate-600">
        Đọc đề thi chung bên dưới, sau đó hoàn thiện thông tin giải pháp của đội. Autosave khi rời ô nhập.
      </p>
      <div className="mt-6">
        <AuditionForm
          initialStatus={submission.status}
          challenge={auditionContent.challenge.published}
          formConfig={getPublishedAuditionFormConfig(auditionContent)}
          settings={{
            auditionVideoMode: competition.settings.auditionVideoMode,
            auditionVideoRequired: competition.settings.auditionVideoRequired,
            demoUrlRequired: competition.settings.demoUrlRequired,
            repositoryUrlRequired: competition.settings.repositoryUrlRequired,
            documentUploadRequired: competition.settings.documentUploadRequired,
            promptLogRequired: competition.settings.promptLogRequired,
          }}
          deadline={{
            phase: deadlineView.phase,
            effectiveCloseAtIso: deadlineView.effectiveCloseAt?.toISOString() ?? null,
            globalCloseAtIso: deadlineView.globalCloseAt?.toISOString() ?? null,
            hasOverride: deadlineView.hasOverride,
            participantMutationsAllowed: deadlineView.participantMutationsAllowed,
          }}
          values={{
            submissionTitle: version?.submissionTitle ?? "",
            targetUsers: version?.targetUsers ?? "",
            solutionSummary: version?.solutionSummary ?? "",
            expectedImpact: version?.expectedImpact ?? "",
            geminiUsageSummary: version?.geminiUsageSummary ?? "",
            promptingProcessSummary: version?.promptingProcessSummary ?? "",
            technicalApproach: version?.technicalApproach ?? "",
            introVideoUrl: version?.introVideoUrl ?? "",
            deployedDemoUrl: version?.deployedDemoUrl ?? "",
            repositoryUrl: version?.repositoryUrl ?? "",
            geminiConversationShareUrl: version?.geminiConversationShareUrl ?? "",
            originalityDeclaration: String(version?.originalityDeclaration ?? false),
          }}
        />
      </div>
    </div>
  );
}
