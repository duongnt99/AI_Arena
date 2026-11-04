"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  LiveScreenViewerManager,
  type MonitorConnectionSnapshot,
  type MonitorTeamRef,
  type PresenceState,
} from "@/lib/live-screen-viewer-manager";

type MonitorContextValue = {
  manager: LiveScreenViewerManager;
  setMediaFocus: (registrationId: string | null) => void;
};

const MonitorContext = createContext<MonitorContextValue | null>(null);

declare global {
  interface Window {
    __LIVE_SCREEN_MONITOR_DEBUG__?: () => ReturnType<LiveScreenViewerManager["getDebugStats"]>;
  }
}

export function LiveScreenMonitorProvider({
  contestSessionId,
  teams,
  mediaRegistrationId,
  children,
}: {
  contestSessionId: string;
  teams: MonitorTeamRef[];
  mediaRegistrationId: string | null;
  children: ReactNode;
}) {
  const teamsKey = teams.map((t) => `${t.registrationId}:${t.preferredParticipantId}`).join(",");
  const managerRef = useRef<LiveScreenViewerManager | null>(null);
  const manager = useMemo(() => {
    return new LiveScreenViewerManager(contestSessionId, teams);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- teamsKey stabilizes team list
  }, [contestSessionId, teamsKey]);

  useEffect(() => {
    managerRef.current = manager;
  }, [manager]);

  useEffect(() => {
    const removeWindowHandlers = manager.start();
    if (typeof window !== "undefined") {
      window.__LIVE_SCREEN_MONITOR_DEBUG__ = () => manager.getDebugStats();
    }
    return () => {
      removeWindowHandlers?.();
      manager.dispose();
      managerRef.current = null;
      if (typeof window !== "undefined" && window.__LIVE_SCREEN_MONITOR_DEBUG__) {
        delete window.__LIVE_SCREEN_MONITOR_DEBUG__;
      }
    };
  }, [manager]);

  useEffect(() => {
    manager.setMediaFocus(mediaRegistrationId);
  }, [manager, mediaRegistrationId]);

  const value = useMemo(
    () => ({
      manager,
      setMediaFocus: (registrationId: string | null) => manager.setMediaFocus(registrationId),
    }),
    [manager],
  );

  return <MonitorContext.Provider value={value}>{children}</MonitorContext.Provider>;
}

function useManager() {
  const ctx = useContext(MonitorContext);
  if (!ctx) throw new Error("LiveScreenMonitorProvider required");
  return ctx;
}

function subscribeManager(manager: LiveScreenViewerManager, listener: () => void) {
  return manager.subscribe(listener);
}

function getManagerSnapshot(manager: LiveScreenViewerManager): MonitorConnectionSnapshot {
  return manager.getSnapshot();
}

export function useLiveScreenMonitorSnapshot() {
  const { manager } = useManager();
  return useSyncExternalStore(
    (listener) => subscribeManager(manager, listener),
    () => getManagerSnapshot(manager),
    () => getManagerSnapshot(manager),
  );
}

export function useLiveScreenPresence(registrationId: string): {
  presence: PresenceState;
  wsState: MonitorConnectionSnapshot["wsState"];
} {
  const snapshot = useLiveScreenMonitorSnapshot();
  const presence = snapshot.presenceByRegistration.get(registrationId) ?? {
    status: "idle",
    participantName: "",
  };
  return { presence, wsState: snapshot.wsState };
}

export function useLiveScreenMedia() {
  const { manager } = useManager();
  const markMediaReady = useCallback((stream: MediaStream) => manager.markMediaReady(stream), [manager]);
  const snapshot = useLiveScreenMonitorSnapshot();
  return {
    stream: snapshot.mediaStream,
    ready: snapshot.mediaReady,
    markMediaReady,
    recovering: snapshot.recovering,
    mediaRegistrationId: snapshot.mediaRegistrationId,
    wsState: snapshot.wsState,
  };
}

export function useLiveScreenMonitorFocus() {
  return useManager();
}
