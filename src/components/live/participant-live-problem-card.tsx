"use client";

import type { MatchStatus } from "@prisma/client";
import { Card } from "@/components/ui/form";
import { isParticipantProblemVisible } from "@/lib/participant-problem-visibility";
import { useEventState } from "@/components/live/use-event-state";

const PREP_TITLE = "Đề thi đang được chuẩn bị";
const PREP_PROMPT = "Ban Tổ chức chưa công bố nội dung đề.";

export function ParticipantLiveProblemCard({
  matchStatus,
  fallbackProblem,
  rehearsalRunId,
}: {
  matchStatus: MatchStatus;
  fallbackProblem: { title: string; prompt: string } | null;
  rehearsalRunId?: string;
}) {
  const eventState = useEventState(2500, rehearsalRunId);
  const synced = eventState !== null;
  const eventProblem = eventState?.match?.problem ?? null;

  const gatedFallback =
    isParticipantProblemVisible(matchStatus) && fallbackProblem ? fallbackProblem : null;

  let title: string;
  let prompt: string;
  if (synced) {
    if (!eventProblem?.title?.trim() && !eventProblem?.prompt?.trim()) {
      title = PREP_TITLE;
      prompt = PREP_PROMPT;
    } else {
      title = eventProblem?.title?.trim() || PREP_TITLE;
      prompt = eventProblem?.prompt?.trim() || PREP_PROMPT;
    }
  } else if (gatedFallback?.title?.trim() || gatedFallback?.prompt?.trim()) {
    title = gatedFallback.title.trim() || PREP_TITLE;
    prompt = gatedFallback.prompt.trim() || PREP_PROMPT;
  } else {
    title = PREP_TITLE;
    prompt = PREP_PROMPT;
  }

  return (
    <Card className="mt-6">
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700">{prompt}</p>
    </Card>
  );
}
