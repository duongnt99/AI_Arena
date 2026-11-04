"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { LiveDuelSourceViewer, type DuelSourceSnapshot } from "@/lib/live-duel-source-viewer";
import type { DuelSide, DuelSourceKind } from "@/server/domain/live-duel";

export type DuelViewers = Record<DuelSide, Record<DuelSourceKind, LiveDuelSourceViewer>>;

export const EMPTY_DUEL_SOURCE: DuelSourceSnapshot = {
  wsState: "connecting",
  status: "idle",
  stream: null,
  mediaReady: false,
  recovering: false,
  participantName: "",
  micEnabled: false,
  ready: false,
};

const noopSubscribe = () => () => undefined;
const emptySnapshot = () => EMPTY_DUEL_SOURCE;

export function useDuelSnapshot(viewer: LiveDuelSourceViewer | null): DuelSourceSnapshot {
  return useSyncExternalStore(
    viewer ? viewer.subscribe.bind(viewer) : noopSubscribe,
    viewer ? viewer.getSnapshot.bind(viewer) : emptySnapshot,
    emptySnapshot,
  );
}

/**
 * Four independent source viewers (screen/camera × team A/B), each with its own socket and peer, so one
 * failing source never blocks or freezes the others. Created only while the duel is enabled.
 */
export function useDuelViewers(params: {
  contestSessionId: string;
  registrationA: string | null;
  registrationB: string | null;
  enabled: boolean;
}): DuelViewers | null {
  const { contestSessionId, registrationA, registrationB, enabled } = params;
  // Constructing a viewer has no side effects (no socket until start()), so it is safe to build in render.
  const viewers = useMemo<DuelViewers | null>(() => {
    if (!enabled || !registrationA || !registrationB) return null;
    return {
      A: {
        screen: new LiveDuelSourceViewer(contestSessionId, registrationA, "screen"),
        camera: new LiveDuelSourceViewer(contestSessionId, registrationA, "camera"),
      },
      B: {
        screen: new LiveDuelSourceViewer(contestSessionId, registrationB, "screen"),
        camera: new LiveDuelSourceViewer(contestSessionId, registrationB, "camera"),
      },
    };
  }, [contestSessionId, registrationA, registrationB, enabled]);

  useEffect(() => {
    if (!viewers) return;
    const all = [viewers.A.screen, viewers.A.camera, viewers.B.screen, viewers.B.camera];
    const stops = all.map((viewer) => viewer.start());
    return () => {
      for (const stop of stops) stop();
      for (const viewer of all) viewer.dispose();
    };
  }, [viewers]);

  return viewers;
}
