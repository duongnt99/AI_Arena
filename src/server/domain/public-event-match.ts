import type { MatchStatus } from "@prisma/client";
import { isParticipantProblemVisible } from "@/lib/participant-problem-visibility";

export { isParticipantProblemVisible } from "@/lib/participant-problem-visibility";

export function publicEventMatchProblem(match: {
  status: MatchStatus;
  problemTitle: string;
  problemPrompt: string;
}): { title: string; prompt: string } | null {
  if (!isParticipantProblemVisible(match.status)) {
    return null;
  }
  const title = match.problemTitle.trim();
  const prompt = match.problemPrompt.trim();
  if (!title && !prompt) return null;
  return { title, prompt };
}

/** Safe server-rendered fallback for participant routes. */
export function participantLiveProblemFallback(match: {
  status: MatchStatus;
  problemTitle: string;
  problemPrompt: string;
}): { title: string; prompt: string } | null {
  return publicEventMatchProblem(match);
}

export function publicEventMatchTwist(
  twists: Array<{ title: string; content: string; status: string }>,
): { title: string; content: string } | null {
  const revealed = twists.find((twist) => twist.status === "REVEALED");
  if (!revealed) return null;
  return { title: revealed.title, content: revealed.content };
}
