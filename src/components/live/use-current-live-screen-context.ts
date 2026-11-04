"use client";

import { useEffect, useRef, useState } from "react";
import { latestLiveScreenFocus, liveScreenFocusRevision, subscribeLiveScreenFocus } from "@/lib/live-screen-focus-client";
import { applyLiveScreenFocus } from "@/lib/live-screen-focus-reconciliation";
import type { CurrentMatchLiveScreenContext } from "@/server/services/live-screen-service";

export function useCurrentLiveScreenContext(intervalMs = 3000, rehearsalRunId?: string) {
  const scope = rehearsalRunId ?? "production";
  const [stored, setStored] = useState<{ scope: string; value: CurrentMatchLiveScreenContext | null }>({ scope, value: null });
  const context = stored.scope === scope ? stored.value : null;
  const [accessDenied, setAccessDenied] = useState(false);
  const current = useRef(context);
  useEffect(() => { current.current = context; }, [context]);
  useEffect(() => {
    let cancelled = false;
    let sequence = 0;
    const unsubscribe = subscribeLiveScreenFocus((focus) => {
      if (!cancelled) setStored((value) => value.scope === scope ? { scope, value: applyLiveScreenFocus(value.value, focus) } : value);
    });
    const url = rehearsalRunId
      ? `/api/rehearsal/${rehearsalRunId}/live-screen/current-match`
      : "/api/live-screen/current-match";
    const load = async () => {
      const request = ++sequence;
      const sessionId = current.current?.contestSessionId;
      const revision = sessionId ? liveScreenFocusRevision(sessionId) : 0;
      try {
        const response = await fetch(url, { cache: "no-store" });
        if (cancelled || request !== sequence) return;
        if (response.status === 401 || response.status === 403) {
          setAccessDenied(true);
          setStored({ scope, value: null });
          return;
        }
        if (!response.ok) return;
        let payload = await response.json() as CurrentMatchLiveScreenContext | null;
        if (cancelled || request !== sequence) return;
        if (sessionId && payload?.contestSessionId === sessionId && liveScreenFocusRevision(sessionId) !== revision) {
          const focus = latestLiveScreenFocus(sessionId);
          if (focus) payload = applyLiveScreenFocus(payload, focus);
        }
        setStored({ scope, value: payload });
        setAccessDenied(false);
      } catch { /* Keep the last context until the next reconciliation poll. */ }
    };
    void load();
    const timer = setInterval(() => void load(), intervalMs);
    return () => { cancelled = true; clearInterval(timer); unsubscribe(); };
  }, [intervalMs, rehearsalRunId, scope]);
  return { context, accessDenied };
}
