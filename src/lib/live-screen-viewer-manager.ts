import { liveScreenWebSocketUrl, loadLiveScreenConfig, shouldIgnoreViewerSignalingMessage, type LiveScreenConfig } from "@/lib/live-screen-client";
import { LIVE_SCREEN_RECONCILE_DELAYS_MS, reconcileMediaConnection } from "@/lib/live-screen-media-reconciler";
import { LIVE_SCREEN_MAX_RECONNECT_DELAY_MS, LIVE_SCREEN_MIN_OFFER_INTERVAL_MS } from "@/lib/live-screen-viewer-shared";
import { LiveScreenViewerPeer, type LiveScreenSignal } from "@/lib/live-screen-negotiation";
import { receiveLiveScreenFocus, registerLiveScreenFocusSender } from "@/lib/live-screen-focus-client";

export type MonitorTeamRef = { registrationId: string; preferredParticipantId: string };
export type PresenceState = { status: string; participantName: string };
export type MonitorConnectionSnapshot = {
  wsState: "connecting" | "connected" | "disconnected";
  recovering: boolean;
  mediaStream: MediaStream | null;
  mediaReady: boolean;
  mediaRegistrationId: string | null;
  presenceByRegistration: ReadonlyMap<string, PresenceState>;
};

export class LiveScreenViewerManager {
  private readonly teamsByRegistration = new Map<string, MonitorTeamRef>();
  private readonly listeners = new Set<() => void>();
  private snapshot: MonitorConnectionSnapshot = {
    wsState: "connecting", recovering: false, mediaStream: null, mediaReady: false,
    mediaRegistrationId: null, presenceByRegistration: new Map(),
  };
  private socket: WebSocket | null = null;
  private config: LiveScreenConfig | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconcileTimer: ReturnType<typeof setTimeout> | null = null;
  private reconcileAttempt = 0;
  private reconnectAttempts = 0;
  private lastOfferAt = 0;
  private unmounted = false;
  private connecting = false;
  private socketGeneration = 0;
  private focusParticipantId: string | null = null;
  private mediaFocusGeneration = 0;
  private signalingReplicaId: string | null = null;
  private unregisterFocusSender: (() => void) | null = null;
  private readonly media = new LiveScreenViewerPeer({
    onReset: () => this.patch({ mediaStream: null, mediaReady: false, recovering: true }),
    onStream: (stream) => this.patch({ mediaStream: stream, mediaReady: false, recovering: true }),
    onReady: () => {
      this.cancelReconcileRetry();
      this.patch({ mediaReady: true, recovering: false });
    },
    onFailure: (id) => this.recoverMedia(id),
  });

  constructor(
    private readonly contestSessionId: string,
    teams: MonitorTeamRef[],
    private readonly singleTarget?: MonitorTeamRef,
  ) {
    for (const team of teams) this.teamsByRegistration.set(team.registrationId, team);
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot() { return this.snapshot; }

  getDebugStats() {
    return {
      webSocketCount: this.socket ? 1 : 0, peerConnectionCount: this.media.peer ? 1 : 0,
      wsState: this.snapshot.wsState, mediaRegistrationId: this.snapshot.mediaRegistrationId,
      mediaFocusGeneration: this.mediaFocusGeneration, reconnectAttempts: this.reconnectAttempts,
      signalingReplicaId: this.signalingReplicaId, negotiationId: this.media.negotiationId,
      mediaReady: this.snapshot.mediaReady,
    };
  }

  start() {
    this.unmounted = false;
    void this.connect();
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (this.snapshot.wsState !== "connected") void this.connect();
      else this.reconcileNow();
    };
    const onOnline = () => void this.connect();
    if (typeof document === "undefined") return;
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
    };
  }

  dispose() {
    this.send({ type: "viewer-left" });
    this.unmounted = true;
    this.socketGeneration += 1;
    this.connecting = false;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.cancelReconcileRetry();
    this.unregisterFocusSender?.();
    this.unregisterFocusSender = null;
    const socket = this.socket;
    this.socket = null;
    socket?.close();
    this.closePeer();
    this.listeners.clear();
  }

  setMediaFocus(registrationId: string | null) {
    const team = registrationId ? this.teamsByRegistration.get(registrationId) : undefined;
    const focus = team?.registrationId ?? null;
    const participant = team?.preferredParticipantId ?? null;
    if (this.snapshot.mediaRegistrationId === focus && this.focusParticipantId === participant) {
      this.reconcileNow();
      return;
    }
    this.mediaFocusGeneration += 1;
    this.focusParticipantId = participant;
    this.lastOfferAt = 0;
    this.cancelReconcileRetry();
    this.closePeer();
    this.patch({ mediaRegistrationId: focus, recovering: Boolean(focus) });
    if (this.snapshot.wsState === "connected") {
      // Server performs old-focus cleanup and requests exactly one new negotiation.
      this.sendFocus();
      this.scheduleReconcileRetry();
    }
  }

  markMediaReady(stream: MediaStream) { this.media.markFirstFrame(stream); }

  private focusToken() { return String(this.mediaFocusGeneration); }

  private sendFocus() {
    if (this.send({
      type: "viewer-set-focus", registrationId: this.singleTarget?.registrationId ?? this.snapshot.mediaRegistrationId,
      preferredParticipantId: this.singleTarget?.preferredParticipantId ?? this.focusParticipantId,
      subscribeMedia: Boolean(this.snapshot.mediaRegistrationId), focusToken: this.focusToken(),
    })) this.lastOfferAt = Date.now();
  }

  private patch(partial: Partial<MonitorConnectionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...partial };
    for (const listener of this.listeners) listener();
  }

  private closePeer() {
    this.media.close();
    this.patch({ mediaStream: null, mediaReady: false });
  }

  private send(message: Record<string, unknown>) {
    if (!this.unmounted && this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
      return true;
    }
    return false;
  }

  private cancelReconcileRetry() {
    if (this.reconcileTimer) clearTimeout(this.reconcileTimer);
    this.reconcileTimer = null;
    this.reconcileAttempt = 0;
  }

  private scheduleReconcileRetry() {
    if (this.unmounted || !this.snapshot.mediaRegistrationId || this.snapshot.mediaReady || this.reconcileTimer) return;
    const delay = LIVE_SCREEN_RECONCILE_DELAYS_MS[Math.min(this.reconcileAttempt++, LIVE_SCREEN_RECONCILE_DELAYS_MS.length - 1)];
    this.reconcileTimer = setTimeout(() => {
      this.reconcileTimer = null;
      this.reconcileNow();
      this.scheduleReconcileRetry();
    }, delay);
  }

  private requestOffer(restartNegotiationId?: string) {
    if (!this.snapshot.mediaRegistrationId || this.snapshot.wsState !== "connected") return;
    const now = Date.now();
    if (!restartNegotiationId && now - this.lastOfferAt < LIVE_SCREEN_MIN_OFFER_INTERVAL_MS) return;
    if (this.send({ type: "viewer-request-offer", focusToken: this.focusToken(), restartNegotiationId })) this.lastOfferAt = now;
    this.scheduleReconcileRetry();
  }

  private recoverMedia(id: string) {
    if (this.unmounted || this.media.negotiationId !== id) return;
    this.closePeer();
    this.patch({ recovering: Boolean(this.snapshot.mediaRegistrationId) });
    this.requestOffer(id);
  }

  private reconcileNow() {
    if (this.unmounted) return;
    const action = reconcileMediaConnection({
      mediaEnabled: true, desiredRegistrationId: this.snapshot.mediaRegistrationId,
      wsConnected: this.snapshot.wsState === "connected",
      publisherStatus: this.snapshot.presenceByRegistration.get(this.snapshot.mediaRegistrationId ?? "")?.status ?? "idle",
      hasPeer: Boolean(this.media.peer), hasMediaStream: Boolean(this.media.stream), mediaReady: this.media.ready,
      peerConnectionState: this.media.peer?.connectionState ?? null,
      negotiateStartedAt: this.media.startedAt, now: Date.now(),
    });
    if (action.type === "recover_peer" && this.media.negotiationId) this.recoverMedia(this.media.negotiationId);
    else if (action.type === "request_offer") this.requestOffer();
  }

  private scheduleWsReconnect() {
    if (this.unmounted || this.reconnectTimer) return;
    const delay = Math.min(500 * 2 ** Math.min(this.reconnectAttempts++, 8), LIVE_SCREEN_MAX_RECONNECT_DELAY_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }

  private applyPresence(message: Record<string, unknown>, reset = false) {
    const publishers = reset && Array.isArray(message.publishers) ? message.publishers : [message];
    const map = reset ? new Map<string, PresenceState>() : new Map(this.snapshot.presenceByRegistration);
    for (const item of publishers as Record<string, unknown>[]) {
      const registrationId = String(item.registrationId ?? this.singleTarget?.registrationId ?? "");
      const team = this.teamsByRegistration.get(registrationId);
      if (!team || String(item.participantId) !== team.preferredParticipantId) continue;
      map.set(registrationId, { status: String(item.status ?? "idle").toLowerCase(), participantName: String(item.participantName ?? "") });
    }
    this.patch({ presenceByRegistration: map });
    const status = map.get(this.snapshot.mediaRegistrationId ?? "")?.status;
    if (status === "stopped" || status === "disconnected") {
      this.closePeer();
      this.cancelReconcileRetry();
      this.patch({ recovering: false });
    } else this.reconcileNow();
  }

  private async connect() {
    if (this.unmounted || this.connecting || (this.socket && this.socket.readyState <= WebSocket.OPEN)) return;
    this.connecting = true;
    const generation = ++this.socketGeneration;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.patch({ wsState: "connecting" });
    try {
      const config = this.config ?? await loadLiveScreenConfig();
      if (this.unmounted || generation !== this.socketGeneration) return;
      this.config = config;
      const socket = new WebSocket(liveScreenWebSocketUrl(config.websocketPath));
      this.socket = socket;
      const current = () => !this.unmounted && generation === this.socketGeneration && this.socket === socket;
      const joinTimeout = setTimeout(() => { if (current()) socket.close(); }, 8_000);
      socket.onopen = () => {
        if (!current()) return;
        socket.send(JSON.stringify({
          type: this.singleTarget ? "viewer-join" : "viewer-join-monitor", protocolVersion: 2,
          contestSessionId: this.contestSessionId,
          ...(this.singleTarget ? { registrationId: this.singleTarget.registrationId } : { mediaRegistrationId: this.snapshot.mediaRegistrationId }),
          preferredParticipantId: this.singleTarget?.preferredParticipantId ?? this.focusParticipantId,
          subscribeMedia: Boolean(this.snapshot.mediaRegistrationId), focusToken: this.focusToken(),
        }));
      };
      socket.onmessage = (event) => {
        if (!current()) return;
        let message: Record<string, unknown>;
        try { message = JSON.parse(String(event.data)) as Record<string, unknown>; } catch { return; }
        const type = String(message.type ?? "");
        if (type === "connected") {
          this.signalingReplicaId = typeof message.replicaId === "string" ? message.replicaId : null;
        } else if (type === "viewer-snapshot") {
          clearTimeout(joinTimeout);
          this.reconnectAttempts = 0;
          this.lastOfferAt = Date.now();
          this.patch({ wsState: "connected", recovering: Boolean(this.snapshot.mediaRegistrationId) && !this.media.ready });
          this.unregisterFocusSender?.();
          this.unregisterFocusSender = registerLiveScreenFocusSender(this.contestSessionId, (payload) => current() && this.send(payload));
          this.applyPresence(message, true);
          if (message.focusToken !== this.focusToken()) this.sendFocus();
          this.scheduleReconcileRetry();
        } else if (type === "presentation-focus") {
          receiveLiveScreenFocus(message, this.contestSessionId);
        } else if (type === "publisher-status") {
          this.applyPresence(message);
        } else if (type === "offer" || type === "ice-candidate") {
          const focusToken = this.focusToken();
          const participantId = this.focusParticipantId;
          if (!this.snapshot.mediaRegistrationId || message.focusToken !== focusToken || String(message.participantId) !== participantId || typeof message.negotiationId !== "string") return;
          const valid = () => current() && this.focusToken() === focusToken && this.focusParticipantId === participantId;
          const signal = message as LiveScreenSignal;
          if (type === "offer") {
            void this.media.receiveOffer(signal, { iceServers: config.iceServers }, (payload) => { if (valid()) this.send(payload); }, valid);
          } else this.media.receiveIce(signal, valid);
        } else if (type === "error" && !shouldIgnoreViewerSignalingMessage(message)) {
          clearTimeout(joinTimeout);
          socket.close();
        }
      };
      socket.onclose = () => {
        clearTimeout(joinTimeout);
        if (!current()) return;
        this.socket = null;
        this.unregisterFocusSender?.();
        this.unregisterFocusSender = null;
        this.closePeer();
        this.patch({ wsState: "disconnected", recovering: Boolean(this.snapshot.mediaRegistrationId) });
        this.scheduleWsReconnect();
      };
      socket.onerror = () => { if (current()) socket.close(); };
    } catch {
      if (!this.unmounted && generation === this.socketGeneration) {
        this.patch({ wsState: "disconnected" });
        this.scheduleWsReconnect();
      }
    } finally {
      if (generation === this.socketGeneration) this.connecting = false;
    }
  }
}
