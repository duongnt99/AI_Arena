import {
  liveScreenWebSocketUrl,
  loadLiveScreenConfig,
  shouldIgnoreViewerSignalingMessage,
  type LiveScreenConfig,
} from "@/lib/live-screen-client";
import { LiveScreenViewerPeer, type LiveScreenSignal } from "@/lib/live-screen-negotiation";
import { LIVE_SCREEN_MAX_RECONNECT_DELAY_MS, LIVE_SCREEN_MIN_OFFER_INTERVAL_MS } from "@/lib/live-screen-viewer-shared";
import { pickDuelPublisher, type DuelSourceKind, type DuelSourceStatus } from "@/server/domain/live-duel";

export type DuelSourceSnapshot = {
  wsState: "connecting" | "connected" | "disconnected";
  status: DuelSourceStatus;
  stream: MediaStream | null;
  mediaReady: boolean;
  recovering: boolean;
  participantName: string;
  micEnabled: boolean;
  ready: boolean;
};

type PublisherPresence = {
  participantId: string;
  participantName: string;
  slot: number;
  status: string;
  micEnabled: boolean;
  ready: boolean;
};

const WATCHDOG_INTERVAL_MS = 3_000;
const STALLED_NEGOTIATION_MS = 12_000;

/**
 * Receives ONE source (screen or camera) of ONE team in a contest session over the existing live-screen
 * signaling socket (`viewer-join` + `sourceKind`). Operator/Stage open one instance per source, so four
 * independent video tracks never share a negotiation and one failing source never freezes the others.
 *
 * It reuses the existing `LiveScreenViewerPeer` (negotiation ids, ICE buffering, first-frame watchdog).
 * Stale frames are never kept: closing/stopping always clears the stream.
 */
export class LiveDuelSourceViewer {
  private readonly listeners = new Set<() => void>();
  private snapshot: DuelSourceSnapshot = {
    wsState: "connecting",
    status: "idle",
    stream: null,
    mediaReady: false,
    recovering: false,
    participantName: "",
    micEnabled: false,
    ready: false,
  };
  private socket: WebSocket | null = null;
  private config: LiveScreenConfig | null = null;
  private socketGeneration = 0;
  private connecting = false;
  private unmounted = false;
  private subscribed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private lastOfferAt = 0;
  private focusGeneration = 0;
  private focusParticipantId: string | null = null;
  private focusSent = false;
  private stickyParticipantId: string | null = null;
  private lastTerminal: DuelSourceStatus | null = null;
  private publishers = new Map<string, PublisherPresence>();
  private readonly media = new LiveScreenViewerPeer({
    onReset: () => this.patch({ stream: null, mediaReady: false, recovering: true }),
    onStream: (stream) => this.patch({ stream, mediaReady: false, recovering: true }),
    onReady: () => this.patch({ mediaReady: true, recovering: false }),
    onFailure: (id) => this.recover(id),
  });

  constructor(
    private readonly contestSessionId: string,
    private readonly registrationId: string,
    private readonly sourceKind: DuelSourceKind,
  ) {}

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot() {
    return this.snapshot;
  }

  getDebugStats() {
    return {
      sourceKind: this.sourceKind,
      wsState: this.snapshot.wsState,
      webSocketCount: this.socket ? 1 : 0,
      peerConnectionCount: this.media.peer ? 1 : 0,
      negotiationId: this.media.negotiationId,
      mediaReady: this.snapshot.mediaReady,
      focusGeneration: this.focusGeneration,
    };
  }

  start() {
    this.unmounted = false;
    void this.connect();
    this.watchdog = setInterval(() => this.reconcile(), WATCHDOG_INTERVAL_MS);
    if (typeof document === "undefined") return () => undefined;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (this.snapshot.wsState !== "connected") void this.connect();
    };
    const onOnline = () => void this.connect();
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
    if (this.watchdog) clearInterval(this.watchdog);
    this.watchdog = null;
    const socket = this.socket;
    this.socket = null;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      if (socket.readyState <= WebSocket.OPEN) socket.close();
    }
    this.media.close();
    this.patch({ stream: null, mediaReady: false, recovering: false });
  }

  /** Subscribe/unsubscribe media only (presence is always tracked). Stage stays dark in Standby. */
  setSubscribed(enabled: boolean) {
    if (this.subscribed === enabled) return;
    this.subscribed = enabled;
    this.applyFocus();
  }

  markMediaReady(stream: MediaStream) {
    this.media.markFirstFrame(stream);
  }

  private patch(partial: Partial<DuelSourceSnapshot>) {
    this.snapshot = { ...this.snapshot, ...partial };
    for (const listener of this.listeners) listener();
  }

  private send(message: Record<string, unknown>) {
    if (!this.unmounted && this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(message));
      return true;
    }
    return false;
  }

  private focusToken() {
    return String(this.focusGeneration);
  }

  private selected() {
    const id = pickDuelPublisher([...this.publishers.values()], this.stickyParticipantId);
    this.stickyParticipantId = id;
    return id ? (this.publishers.get(id) ?? null) : null;
  }

  private syncPresence() {
    const selected = this.selected();
    this.patch({
      status: (selected?.status ?? this.lastTerminal ?? "idle") as DuelSourceStatus,
      participantName: selected?.participantName ?? this.snapshot.participantName,
      micEnabled: selected?.micEnabled ?? false,
      ready: selected?.ready ?? false,
      ...(selected ? {} : { recovering: false }),
    });
    this.applyFocus();
  }

  private closePeer() {
    this.media.close();
    this.patch({ stream: null, mediaReady: false });
  }

  /** Server unsubscribes the old publisher and requests exactly one offer for the new target. */
  private applyFocus() {
    if (this.snapshot.wsState !== "connected") return;
    const desired = this.subscribed ? (this.selected()?.participantId ?? null) : null;
    if (desired === this.focusParticipantId && this.focusSent) return;
    this.focusParticipantId = desired;
    this.focusGeneration += 1;
    this.lastOfferAt = 0;
    this.closePeer();
    this.patch({ recovering: Boolean(desired) });
    this.focusSent = this.send({
      type: "viewer-set-focus",
      registrationId: this.registrationId,
      preferredParticipantId: desired ?? "",
      subscribeMedia: Boolean(desired),
      focusToken: this.focusToken(),
    });
    if (this.focusSent) this.lastOfferAt = Date.now();
  }

  private requestOffer(restartNegotiationId?: string) {
    if (!this.focusParticipantId || this.snapshot.wsState !== "connected") return;
    const now = Date.now();
    if (!restartNegotiationId && now - this.lastOfferAt < LIVE_SCREEN_MIN_OFFER_INTERVAL_MS) return;
    if (this.send({ type: "viewer-request-offer", focusToken: this.focusToken(), restartNegotiationId })) {
      this.lastOfferAt = now;
    }
  }

  private recover(negotiationId: string) {
    if (this.unmounted || this.media.negotiationId !== negotiationId) return;
    this.closePeer();
    this.patch({ recovering: Boolean(this.focusParticipantId) });
    this.requestOffer(negotiationId);
  }

  /** Periodic self-heal: stalled/failed negotiations get one fresh offer; never replays old frames. */
  private reconcile() {
    if (this.unmounted || !this.focusParticipantId || this.snapshot.wsState !== "connected") return;
    const status = this.snapshot.status;
    if (status !== "active" && status !== "connecting" && status !== "reconnecting") return;
    if (this.media.ready && this.media.peer?.connectionState === "connected") return;
    const state = this.media.peer?.connectionState ?? null;
    const startedAt = this.media.startedAt;
    const stalled = Boolean(startedAt && Date.now() - startedAt > STALLED_NEGOTIATION_MS && !this.media.ready);
    if (state === "failed" || state === "closed" || stalled) {
      if (this.media.negotiationId) this.recover(this.media.negotiationId);
      return;
    }
    if (!this.media.peer) this.requestOffer();
  }

  private scheduleWsReconnect() {
    if (this.unmounted || this.reconnectTimer) return;
    const delay = Math.min(500 * 2 ** Math.min(this.reconnectAttempts++, 8), LIVE_SCREEN_MAX_RECONNECT_DELAY_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.connect();
    }, delay);
  }

  private applyPublishers(items: Record<string, unknown>[], reset: boolean) {
    if (reset) {
      this.publishers = new Map();
      this.lastTerminal = null;
      this.stickyParticipantId = null;
    }
    for (const item of items) {
      if (String(item.registrationId ?? this.registrationId) !== this.registrationId) continue;
      const participantId = String(item.participantId ?? "");
      if (!participantId) continue;
      const status = String(item.status ?? "idle").toLowerCase();
      if (status === "stopped" || status === "disconnected") {
        // Terminal: drop the presence so no stale frame is ever reused as "live".
        this.publishers.delete(participantId);
        this.lastTerminal = status;
        if (this.stickyParticipantId === participantId) this.stickyParticipantId = null;
        continue;
      }
      this.lastTerminal = null;
      this.publishers.set(participantId, {
        participantId,
        participantName: String(item.participantName ?? ""),
        slot: Number(item.slot ?? 1),
        status,
        micEnabled: item.micEnabled === true,
        ready: item.ready === true,
      });
    }
    this.syncPresence();
  }

  private async connect() {
    if (this.unmounted || this.connecting || (this.socket && this.socket.readyState <= WebSocket.OPEN)) return;
    this.connecting = true;
    const generation = ++this.socketGeneration;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    this.patch({ wsState: "connecting" });
    try {
      const config = this.config ?? (await loadLiveScreenConfig());
      if (this.unmounted || generation !== this.socketGeneration) return;
      this.config = config;
      const socket = new WebSocket(liveScreenWebSocketUrl(config.websocketPath));
      this.socket = socket;
      const current = () => !this.unmounted && generation === this.socketGeneration && this.socket === socket;
      const joinTimeout = setTimeout(() => {
        if (current()) socket.close();
      }, 8_000);
      socket.onopen = () => {
        if (!current()) return;
        // Join with media off; focus is applied after the snapshot so the server serves exactly one publisher.
        this.focusSent = false;
        this.focusParticipantId = null;
        socket.send(
          JSON.stringify({
            type: "viewer-join",
            protocolVersion: 2,
            contestSessionId: this.contestSessionId,
            registrationId: this.registrationId,
            sourceKind: this.sourceKind,
            subscribeMedia: false,
            focusToken: "join",
          }),
        );
      };
      socket.onmessage = (event) => {
        if (!current()) return;
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(message.type ?? "");
        if (type === "viewer-snapshot") {
          clearTimeout(joinTimeout);
          this.reconnectAttempts = 0;
          this.focusSent = false;
          this.focusParticipantId = null;
          this.patch({ wsState: "connected" });
          this.applyPublishers(Array.isArray(message.publishers) ? (message.publishers as Record<string, unknown>[]) : [], true);
        } else if (type === "publisher-status") {
          if (String(message.sourceKind ?? "screen") !== this.sourceKind) return;
          this.applyPublishers([message], false);
        } else if (type === "offer" || type === "ice-candidate") {
          const focusToken = this.focusToken();
          const participantId = this.focusParticipantId;
          if (!participantId || message.focusToken !== focusToken || String(message.participantId) !== participantId) return;
          if (typeof message.negotiationId !== "string") return;
          const valid = () => current() && this.focusToken() === focusToken && this.focusParticipantId === participantId;
          const signal = message as LiveScreenSignal;
          if (type === "offer") {
            void this.media.receiveOffer(
              signal,
              { iceServers: config.iceServers },
              (payload) => {
                if (valid()) this.send(payload);
              },
              valid,
            );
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
        this.focusSent = false;
        this.closePeer();
        this.patch({ wsState: "disconnected", recovering: Boolean(this.focusParticipantId) });
        this.scheduleWsReconnect();
      };
      socket.onerror = () => {
        if (current()) socket.close();
      };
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
