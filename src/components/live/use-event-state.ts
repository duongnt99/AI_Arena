"use client";

import { useEffect, useState } from "react";

export type LiveTimer = {
  kind?: string;
  status?: string;
  durationSeconds?: number;
  remainingSeconds: number;
};

export type LiveMatch = {
  code?: string;
  status?: string;
  format?: string;
  round?: string;
  competitorA?: { name: string } | null;
  competitorB?: { name: string } | null;
  participants?: Array<{ matchParticipantId: string; name: string; displayOrder: number }>;
  presentationParticipantId?: string | null;
  presentationTeamName?: string | null;
  timers?: LiveTimer[];
  twist?: { title: string; content: string } | null;
  problem?: { title: string; prompt: string } | null;
};

export type LiveEventState = {
  match: LiveMatch | null;
};

export function useEventState(intervalMs = 1000, rehearsalRunId?: string) {
  const [data, setData] = useState<LiveEventState | null>(null);
  useEffect(() => {
    let cancelled = false;
    const url = rehearsalRunId
      ? `/api/rehearsal/${rehearsalRunId}/event-state`
      : "/api/public/event-state";
    const load = () =>
      fetch(url, { cache: "no-store" })
        .then(async (response) => {
          if (response.status === 401 || response.status === 403) {
            if (!cancelled) {
              setData({
                match: null,
              });
            }
            return;
          }
          if (!response.ok) return;
          const payload = (await response.json()) as LiveEventState;
          if (!cancelled) setData(payload);
        })
        .catch(() => undefined);
    load();
    const id = setInterval(load, intervalMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [intervalMs, rehearsalRunId]);
  return data;
}

export function activeTimer(timers: LiveTimer[] | undefined) {
  if (!timers?.length) return null;
  return timers.find((timer) => timer.status === "RUNNING") ?? timers[0] ?? null;
}
