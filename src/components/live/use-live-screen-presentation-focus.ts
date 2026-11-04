"use client";

import { useEffect, useState } from "react";
import { liveScreenFocusRevision, subscribeLiveScreenFocus, type LiveScreenPresentationFocus } from "@/lib/live-screen-focus-client";

// Poll only the small focus projection; media managers deliver authenticated WS push.
export function useLiveScreenPresentationFocus(initial: LiveScreenPresentationFocus, intervalMs: number) {
  const [focus, setFocus] = useState(initial);
  useEffect(() => {
    let cancelled = false;
    let sequence = 0;
    const sessionId = initial.contestSessionId;
    const unsubscribe = subscribeLiveScreenFocus((next) => {
      if (!cancelled && next.contestSessionId === sessionId) setFocus(next);
    });
    const load = async () => {
      const request = ++sequence;
      const revision = liveScreenFocusRevision(sessionId);
      try {
        const response = await fetch(`/api/live-screen/focus/${encodeURIComponent(sessionId)}`, { cache: "no-store" });
        if (!response.ok) return;
        const next = await response.json() as LiveScreenPresentationFocus;
        if (!cancelled && request === sequence && next.contestSessionId === sessionId && liveScreenFocusRevision(sessionId) === revision) setFocus(next);
      } catch { /* WS and next poll can reconcile. */ }
    };
    void load();
    const timer = setInterval(() => void load(), intervalMs);
    return () => { cancelled = true; clearInterval(timer); unsubscribe(); };
    // Initial SSR props seed the view; subsequent changes are reconciled by push/poll.
  }, [initial.contestSessionId, intervalMs]);
  return focus.contestSessionId === initial.contestSessionId ? focus : initial;
}
