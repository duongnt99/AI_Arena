import type { LiveTimer } from "@/components/live/use-event-state";

const KIND_LABELS: Record<string, string> = {
  SPRINT: "Thực hành",
  PITCH: "Thuyết trình",
  VERDICT: "Công bố kết quả",
};

export function finalsTimerKindLabel(kind: string | undefined): string {
  if (!kind) return "Thời gian";
  return KIND_LABELS[kind] ?? kind;
}

/** Maps match operational status to the timer kind Admin controls for that phase. */
export function timerKindForMatchStatus(matchStatus: string | undefined): string | null {
  switch (matchStatus) {
    case "SPRINT":
      return "SPRINT";
    case "PITCH":
      return "PITCH";
    case "SCORING":
    case "VERDICT":
    case "TIE_REVIEW":
      return "VERDICT";
    default:
      return null;
  }
}

/**
 * Picks the timer the audience should see — RUNNING first, then PAUSED for the current phase,
 * never a COMPLETED timer from an earlier segment unless nothing else is active.
 */
export function selectDisplayTimer(timers: LiveTimer[] | undefined, matchStatus?: string): LiveTimer | null {
  if (!timers?.length) return null;
  const running = timers.find((timer) => timer.status === "RUNNING");
  if (running) {
    return { ...running, remainingSeconds: Math.max(0, running.remainingSeconds) };
  }

  const phaseKind = timerKindForMatchStatus(matchStatus);

  const paused = timers.filter((timer) => timer.status === "PAUSED");
  if (paused.length) {
    const phasePaused = phaseKind ? paused.find((timer) => timer.kind === phaseKind) : null;
    return phasePaused ?? paused[paused.length - 1]!;
  }

  if (phaseKind) {
    const phaseTimer = timers.find((timer) => timer.kind === phaseKind && timer.status !== "COMPLETED");
    if (phaseTimer) return phaseTimer;
  }

  const active = timers.find((timer) => timer.status !== "COMPLETED");
  return active ?? null;
}
