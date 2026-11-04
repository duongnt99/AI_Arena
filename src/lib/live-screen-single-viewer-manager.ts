import { LiveScreenViewerManager, type MonitorConnectionSnapshot } from "@/lib/live-screen-viewer-manager";

export type SingleViewerTarget = {
  registrationId: string;
  preferredParticipantId: string;
  preferredParticipantName: string;
};
export type SingleViewerSnapshot = {
  wsState: "connecting" | "connected" | "disconnected";
  recovering: boolean;
  publisherStatus: string;
  mediaStream: MediaStream | null;
  mediaReady: boolean;
};

/** Same socket, generation, ICE and first-frame guards as the multi-team monitor. */
export class LiveScreenSingleViewerManager {
  private readonly manager: LiveScreenViewerManager;
  private lastBase: MonitorConnectionSnapshot | null = null;
  private snapshot: SingleViewerSnapshot = {
    wsState: "connecting", recovering: false, publisherStatus: "idle", mediaStream: null, mediaReady: false,
  };
  constructor(contestSessionId: string, private readonly target: SingleViewerTarget, subscribeMedia: boolean) {
    this.manager = new LiveScreenViewerManager(contestSessionId, [target], target);
    this.setSubscribeMedia(subscribeMedia);
  }
  setSubscribeMedia(enabled: boolean) { this.manager.setMediaFocus(enabled ? this.target.registrationId : null); }
  subscribe(listener: () => void) { return this.manager.subscribe(listener); }
  start() { return this.manager.start(); }
  dispose() { this.manager.dispose(); }
  markMediaReady(stream: MediaStream) { this.manager.markMediaReady(stream); }
  getSnapshot() {
    const base = this.manager.getSnapshot();
    if (this.lastBase !== base) {
      this.lastBase = base;
      this.snapshot = {
        wsState: base.wsState, recovering: base.recovering, mediaStream: base.mediaStream,
        mediaReady: base.mediaReady, publisherStatus: base.presenceByRegistration.get(this.target.registrationId)?.status ?? "idle",
      };
    }
    return this.snapshot;
  }
  getDebugStats() { return { ...this.manager.getDebugStats(), mode: "single" as const }; }
}
