"use client";

import { useEffect, useState } from "react";
import { remainingTimerSeconds, type TimerStatusValue } from "@/server/domain/timer";
import type { LiveTimer } from "@/components/live/use-event-state";

type ApiTimer = {
  kind: string;
  status: TimerStatusValue;
  durationSeconds: number;
  remainingSnapshot: number;
  startedAt: string | null;
  pausedAt: string | null;
  accumulatedPausedMs: number;
  remainingSeconds: number;
};

function toLiveTimer(timer: ApiTimer): LiveTimer {
  return {
    kind: timer.kind,
    status: timer.status,
    durationSeconds: timer.durationSeconds,
    remainingSeconds: timer.remainingSeconds,
  };
}

function liveRemaining(api: ApiTimer, now: Date): number {
  return remainingTimerSeconds({
    now,
    status: api.status,
    durationSeconds: api.durationSeconds,
    remainingSnapshot: api.remainingSnapshot,
    startedAt: api.startedAt ? new Date(api.startedAt) : null,
    pausedAt: api.pausedAt ? new Date(api.pausedAt) : null,
    accumulatedPausedMs: api.accumulatedPausedMs,
  });
}

/** Official match timers for the CK session shown in Live Duel (same source as Admin control room). */
export function useDuelMatchTimers(matchId: string | null | undefined) {
  const [raw, setRaw] = useState<ApiTimer[]>([]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!matchId) {
      setRaw([]);
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch(`/api/admin/matches/${encodeURIComponent(matchId)}/timers`, { cache: "no-store" });
        if (!response.ok || cancelled) return;
        const payload = (await response.json()) as { timers?: ApiTimer[] };
        if (!cancelled) setRaw(payload.timers ?? []);
      } catch {
        /* keep last values on transient errors */
      }
    };
    void load();
    const poll = setInterval(() => void load(), 1000);
    return () => {
      cancelled = true;
      clearInterval(poll);
    };
  }, [matchId]);

  useEffect(() => {
    const hasRunning = raw.some((timer) => timer.status === "RUNNING");
    if (!hasRunning) return;
    const id = setInterval(() => setTick((value) => value + 1), 250);
    return () => clearInterval(id);
  }, [raw]);

  const timers: LiveTimer[] = raw.map((timer) => {
    const now = new Date();
    let remaining = liveRemaining(timer, now);
    let status = timer.status;
    if (status === "RUNNING" && remaining <= 0) {
      remaining = 0;
      status = "COMPLETED";
    }
    return toLiveTimer({ ...timer, status, remainingSeconds: remaining });
  });

  void tick;
  return timers;
}
