import { requireUser } from "@/lib/auth/guards";
import { Card, Badge } from "@/components/ui/form";
import { ParticipantLiveProblemCard } from "@/components/live/participant-live-problem-card";
import { ParticipantLiveSection } from "@/components/live/duel/participant-live-section";
import { SubmissionEvidenceLink } from "@/components/live/submission-evidence-link";
import { getParticipantLiveScreenContext } from "@/server/services/live-screen-service";
import { matchStatusLabel } from "@/lib/status-labels";

export default async function Page() {
  const user = await requireUser();
  const context = await getParticipantLiveScreenContext(user.id);
  if (!context) {
    return (
      <div>
        <h1 className="display text-3xl">Thi trực tiếp</h1>
        <Card className="mt-6">
          <p className="font-semibold">Chưa có phiên thi dành cho đội của bạn.</p>
          <p className="mt-2 text-sm text-slate-600">Khu vực chia sẻ màn hình sẽ mở khi Ban Tổ chức chọn trận hiện tại.</p>
        </Card>
      </div>
    );
  }
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="display text-3xl">Thi trực tiếp · {context.matchCode}</h1>
        <Badge tone={context.canShare ? "green" : "slate"}>{matchStatusLabel(context.matchStatus)}</Badge>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        {context.registrationType === "TEAM" ? "Đội" : "Thí sinh"}: {context.competitorName}
      </p>
      <ParticipantLiveProblemCard
        matchStatus={context.matchStatus}
        fallbackProblem={context.problem}
      />
      <SubmissionEvidenceLink url={context.submissionEvidenceUrl} />
      <ParticipantLiveSection contestSessionId={context.contestSessionId} canShare={context.canShare} />
    </div>
  );
}
