import { prisma } from "@/lib/db/prisma";
import type { FinalsTimerKind } from "@/server/domain/finals-timer-duration";

export type FinalsTimerDurations = {
  sprintDurationSeconds: number;
  pitchDurationSeconds: number;
  verdictDurationSeconds: number;
};

const KIND_SPECS: Array<{ kind: FinalsTimerKind; seconds: (d: FinalsTimerDurations) => number }> = [
  { kind: "SPRINT", seconds: (d) => d.sprintDurationSeconds },
  { kind: "PITCH", seconds: (d) => d.pitchDurationSeconds },
  { kind: "VERDICT", seconds: (d) => d.verdictDurationSeconds },
];

export type TimerDurationSyncResult = {
  idleUpdated: number;
  pausedDurationUpdated: number;
  runningSkipped: number;
  completedDurationUpdated: number;
  totalUpdated: number;
};

export async function syncTimerDurationsToCompetitionSettings(params: {
  competitionId: string;
  settings: FinalsTimerDurations;
}): Promise<TimerDurationSyncResult> {
  let idleUpdated = 0;
  let pausedDurationUpdated = 0;
  let runningSkipped = 0;
  let completedDurationUpdated = 0;

  for (const { kind, seconds } of KIND_SPECS) {
    const durationSeconds = seconds(params.settings);
    const runningCount = await prisma.timerSession.count({
      where: { kind, status: "RUNNING", match: { competitionId: params.competitionId } },
    });
    runningSkipped += runningCount;

    const idle = await prisma.timerSession.updateMany({
      where: {
        kind,
        status: "IDLE",
        match: { competitionId: params.competitionId },
      },
      data: {
        durationSeconds,
        remainingSnapshot: durationSeconds,
        startedAt: null,
        pausedAt: null,
        accumulatedPausedMs: 0,
      },
    });
    idleUpdated += idle.count;

    const paused = await prisma.timerSession.updateMany({
      where: {
        kind,
        status: "PAUSED",
        match: { competitionId: params.competitionId },
      },
      data: { durationSeconds },
    });
    pausedDurationUpdated += paused.count;

    const completed = await prisma.timerSession.updateMany({
      where: {
        kind,
        status: "COMPLETED",
        match: { competitionId: params.competitionId },
      },
      data: { durationSeconds },
    });
    completedDurationUpdated += completed.count;
  }

  return {
    idleUpdated,
    pausedDurationUpdated,
    runningSkipped,
    completedDurationUpdated,
    totalUpdated: idleUpdated + pausedDurationUpdated + completedDurationUpdated,
  };
}

export async function resetTimerRemainingToStandardDuration(params: {
  matchId: string;
  kind: FinalsTimerKind;
}) {
  const timer = await prisma.timerSession.findUnique({
    where: { matchId_kind: { matchId: params.matchId, kind: params.kind } },
  });
  if (!timer) throw new Error("Không tìm thấy đồng hồ.");
  if (timer.status === "RUNNING") {
    throw new Error("Không thể đặt lại khi đồng hồ đang chạy.");
  }
  await prisma.timerSession.update({
    where: { id: timer.id },
    data: {
      remainingSnapshot: timer.durationSeconds,
      startedAt: null,
      pausedAt: null,
      accumulatedPausedMs: 0,
      status: "IDLE",
      version: { increment: 1 },
    },
  });
}

export async function resetRehearsalTimerKindToStandard(params: {
  competitionId: string;
  kind: FinalsTimerKind;
}) {
  const timers = await prisma.timerSession.findMany({
    where: {
      kind: params.kind,
      status: { in: ["IDLE", "PAUSED"] },
      match: { competitionId: params.competitionId },
    },
  });
  for (const timer of timers) {
    await prisma.timerSession.update({
      where: { id: timer.id },
      data: {
        status: "IDLE",
        remainingSnapshot: timer.durationSeconds,
        startedAt: null,
        pausedAt: null,
        accumulatedPausedMs: 0,
        version: { increment: 1 },
      },
    });
  }
  return timers.length;
}

export type DurationSyncPreviewRow = {
  kind: FinalsTimerKind;
  currentDurationSeconds: number;
  newDurationSeconds: number;
};

export function buildDurationSyncPreview(
  current: FinalsTimerDurations,
  next: FinalsTimerDurations,
): DurationSyncPreviewRow[] {
  return [
    { kind: "SPRINT", currentDurationSeconds: current.sprintDurationSeconds, newDurationSeconds: next.sprintDurationSeconds },
    { kind: "PITCH", currentDurationSeconds: current.pitchDurationSeconds, newDurationSeconds: next.pitchDurationSeconds },
    { kind: "VERDICT", currentDurationSeconds: current.verdictDurationSeconds, newDurationSeconds: next.verdictDurationSeconds },
  ];
}
