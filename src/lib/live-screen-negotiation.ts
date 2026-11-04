export const LIVE_SCREEN_NEGOTIATION_TIMEOUT_MS = 12_000;
export const LIVE_SCREEN_FIRST_FRAME_TIMEOUT_MS = 5_000;
export const LIVE_SCREEN_DISCONNECT_GRACE_MS = 4_000;

// Never log SDP, candidate addresses, participant IDs, or exception messages.
export function liveScreenMediaDiagnostic(operation: string, error: unknown) {
  const knownNames = ["Error", "TypeError", "OperationError", "InvalidStateError", "InvalidAccessError", "NotAllowedError", "NotSupportedError", "AbortError", "SyntaxError"];
  const name = error instanceof Error && knownNames.includes(error.name) ? error.name : "Error";
  console.warn("[live-screen-media]", { operation, error: name });
}

export type LiveScreenSignal = {
  sourceConnectionId: string;
  negotiationId: string;
  focusToken: string;
  payload: RTCSessionDescriptionInit | RTCIceCandidateInit;
};

/** One receiver peer. The socket/focus owner supplies an additional lifetime guard. */
export class LiveScreenViewerPeer {
  peer: RTCPeerConnection | null = null;
  stream: MediaStream | null = null;
  ready = false;
  negotiationId: string | null = null;
  startedAt: number | null = null;
  private sourceConnectionId: string | null = null;
  private pending = new Map<string, RTCIceCandidateInit[]>();
  private retired = new Set<string>();
  private iceErrorLogged = false;
  private negotiationTimer: ReturnType<typeof setTimeout> | null = null;
  private frameTimer: ReturnType<typeof setTimeout> | null = null;
  private disconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(private readonly callbacks: {
    onReset?: () => void;
    onStream: (stream: MediaStream) => void;
    onReady: () => void;
    onFailure: (negotiationId: string) => void;
  }) {}

  private key(source: string, id: string) { return `${source}:${id}`; }

  close(clearPending = true) {
    const id = this.negotiationId;
    if (id) {
      this.retired.add(id);
      if (this.retired.size > 128) this.retired.delete(this.retired.values().next().value!);
    }
    const peer = this.peer;
    this.peer = null;
    this.stream = null;
    this.ready = false;
    this.negotiationId = null;
    this.sourceConnectionId = null;
    this.startedAt = null;
    if (this.negotiationTimer) clearTimeout(this.negotiationTimer);
    if (this.frameTimer) clearTimeout(this.frameTimer);
    if (this.disconnectTimer) clearTimeout(this.disconnectTimer);
    this.negotiationTimer = this.frameTimer = this.disconnectTimer = null;
    if (peer) {
      peer.ontrack = peer.onicecandidate = peer.onconnectionstatechange = null;
      peer.close();
    }
    if (clearPending) this.pending.clear();
  }

  markFirstFrame(stream: MediaStream) {
    if (!this.peer || this.stream !== stream || this.ready) return;
    this.ready = true;
    if (this.negotiationTimer) clearTimeout(this.negotiationTimer);
    if (this.frameTimer) clearTimeout(this.frameTimer);
    if (this.disconnectTimer) clearTimeout(this.disconnectTimer);
    this.negotiationTimer = this.frameTimer = this.disconnectTimer = null;
    this.callbacks.onReady();
  }

  private async addIce(peer: RTCPeerConnection, candidate: RTCIceCandidateInit, current: () => boolean) {
    try {
      await peer.addIceCandidate(candidate);
    } catch (error) {
      if (current() && !this.iceErrorLogged) {
        this.iceErrorLogged = true;
        liveScreenMediaDiagnostic("viewer-add-ice", error);
      }
    }
  }

  receiveIce(signal: LiveScreenSignal, valid: () => boolean) {
    if (!valid() || !signal.negotiationId || this.retired.has(signal.negotiationId)) return;
    const key = this.key(signal.sourceConnectionId, signal.negotiationId);
    const peer = this.peer;
    if (peer && this.negotiationId === signal.negotiationId && this.sourceConnectionId === signal.sourceConnectionId && peer.remoteDescription) {
      void this.addIce(peer, signal.payload as RTCIceCandidateInit, () => valid() && this.peer === peer);
    } else {
      // Bound candidates that arrive before their SDP; never apply them to another peer.
      if (!this.pending.has(key) && this.pending.size >= 4) return;
      const candidates = this.pending.get(key) ?? [];
      if (candidates.length < 128) this.pending.set(key, [...candidates, signal.payload as RTCIceCandidateInit]);
    }
  }

  async receiveOffer(signal: LiveScreenSignal, config: RTCConfiguration, send: (message: Record<string, unknown>) => void, valid: () => boolean) {
    if (!valid() || !signal.negotiationId || this.retired.has(signal.negotiationId)) return;
    if (this.peer && this.negotiationId === signal.negotiationId && this.sourceConnectionId === signal.sourceConnectionId) return;
    const key = this.key(signal.sourceConnectionId, signal.negotiationId);
    const queued = this.pending.get(key) ?? [];
    this.close();
    this.pending.set(key, queued);
    this.callbacks.onReset?.();
    const peer = new RTCPeerConnection(config);
    this.peer = peer;
    this.negotiationId = signal.negotiationId;
    this.sourceConnectionId = signal.sourceConnectionId;
    this.startedAt = Date.now();
    this.iceErrorLogged = false;
    const current = () => valid() && this.peer === peer && this.negotiationId === signal.negotiationId;
    const fail = () => { if (current()) this.callbacks.onFailure(signal.negotiationId); };
    const startFrameWatchdog = () => {
      if (!current() || this.ready || !this.stream || peer.connectionState !== "connected" || this.frameTimer) return;
      this.frameTimer = setTimeout(fail, LIVE_SCREEN_FIRST_FRAME_TIMEOUT_MS);
    };
    this.negotiationTimer = setTimeout(fail, LIVE_SCREEN_NEGOTIATION_TIMEOUT_MS);
    peer.onicecandidate = (event) => {
      if (current() && event.candidate) send({ type: "ice-candidate", targetConnectionId: signal.sourceConnectionId, negotiationId: signal.negotiationId, focusToken: signal.focusToken, payload: event.candidate.toJSON() });
    };
    peer.onconnectionstatechange = () => {
      if (!current()) return;
      if (peer.connectionState === "connected") {
        if (this.disconnectTimer) clearTimeout(this.disconnectTimer);
        this.disconnectTimer = null;
        startFrameWatchdog();
        return;
      }
      // ICE "disconnected" often recovers. Wait before tearing the negotiation down.
      if (peer.connectionState === "disconnected") {
        if (this.disconnectTimer) return;
        this.disconnectTimer = setTimeout(() => {
          this.disconnectTimer = null;
          if (current() && peer.connectionState === "disconnected") fail();
        }, LIVE_SCREEN_DISCONNECT_GRACE_MS);
        return;
      }
      if (peer.connectionState === "failed" || peer.connectionState === "closed") fail();
    };
    peer.ontrack = (event) => {
      if (!current()) return;
      this.stream = event.streams[0] ?? new MediaStream([event.track]);
      this.callbacks.onStream(this.stream);
      startFrameWatchdog();
    };
    try {
      await peer.setRemoteDescription(signal.payload as RTCSessionDescriptionInit);
      if (!current()) return;
      // Delete before draining so candidates arriving during awaits are not erased.
      const candidates = this.pending.get(key) ?? [];
      this.pending.delete(key);
      for (const candidate of candidates) {
        if (!current()) return;
        await this.addIce(peer, candidate, current);
      }
      if (!current()) return;
      const answer = await peer.createAnswer();
      if (!current()) return;
      await peer.setLocalDescription(answer);
      if (current()) send({ type: "answer", targetConnectionId: signal.sourceConnectionId, negotiationId: signal.negotiationId, focusToken: signal.focusToken, payload: answer });
    } catch (error) {
      if (current()) {
        liveScreenMediaDiagnostic("viewer-answer", error);
        fail();
      }
    }
  }
}

/** Webcam bandwidth cap so the camera never starves the screen share (best effort, never throws). */
async function applyVideoSenderLimits(peer: RTCPeerConnection, options: { maxVideoBitrate?: number; maxFramerate?: number }) {
  try {
    for (const sender of peer.getSenders()) {
      if (sender.track?.kind !== "video") continue;
      const parameters = sender.getParameters();
      if (!parameters.encodings || parameters.encodings.length === 0) parameters.encodings = [{}];
      if (options.maxVideoBitrate) parameters.encodings[0].maxBitrate = options.maxVideoBitrate;
      if (options.maxFramerate) parameters.encodings[0].maxFramerate = options.maxFramerate;
      await sender.setParameters(parameters);
    }
  } catch (error) {
    liveScreenMediaDiagnostic("publisher-sender-limits", error);
  }
}

type PublisherNegotiation = {
  peer: RTCPeerConnection;
  negotiationId: string;
  focusToken: string;
  pendingIce: RTCIceCandidateInit[];
  addingAnswer: boolean;
  iceErrorLogged: boolean;
  timer: ReturnType<typeof setTimeout>;
};

/** Publisher single-flight is keyed by viewer, not by the individual request. */
export class LiveScreenPublisherPeers {
  private readonly entries = new Map<string, PublisherNegotiation>();
  private readonly retired = new Set<string>();
  constructor(private readonly send: (message: Record<string, unknown>) => void, private readonly onConnected: () => void) {}

  get peers() { return [...this.entries.values()].map((entry) => entry.peer); }

  closeViewer(viewerId: string, negotiationId?: string) {
    const entry = this.entries.get(viewerId);
    if (!entry || (negotiationId && entry.negotiationId !== negotiationId)) return;
    this.entries.delete(viewerId);
    this.retired.add(entry.negotiationId);
    if (this.retired.size > 128) this.retired.delete(this.retired.values().next().value!);
    clearTimeout(entry.timer);
    entry.peer.onicecandidate = entry.peer.onconnectionstatechange = null;
    entry.peer.close();
  }

  close() { for (const viewerId of this.entries.keys()) this.closeViewer(viewerId); }

  async offer(
    viewerId: string,
    negotiationId: string,
    focusToken: string,
    stream: MediaStream,
    config: RTCConfiguration,
    valid: () => boolean,
    options?: { maxVideoBitrate?: number; maxFramerate?: number },
  ) {
    if (!negotiationId || !valid() || this.retired.has(negotiationId)) return;
    const existing = this.entries.get(viewerId);
    // Same request is always idempotent, including async createOffer/setLocalDescription.
    if (existing?.negotiationId === negotiationId) return;
    // A different ID is issued only after server-side cleanup or an explicit recovery.
    this.closeViewer(viewerId);
    const peer = new RTCPeerConnection(config);
    const entry: PublisherNegotiation = {
      peer, negotiationId, focusToken, pendingIce: [], addingAnswer: false, iceErrorLogged: false,
      timer: setTimeout(() => {
        if (this.entries.get(viewerId) === entry && peer.connectionState !== "connected") this.closeViewer(viewerId);
      }, LIVE_SCREEN_NEGOTIATION_TIMEOUT_MS),
    };
    this.entries.set(viewerId, entry);
    const current = () => valid() && this.entries.get(viewerId) === entry;
    for (const track of stream.getTracks()) peer.addTrack(track, stream);
    peer.onicecandidate = (event) => {
      if (current() && event.candidate) this.send({ type: "ice-candidate", targetConnectionId: viewerId, negotiationId, focusToken, payload: event.candidate.toJSON() });
    };
    peer.onconnectionstatechange = () => {
      if (!current()) return;
      if (peer.connectionState === "connected") {
        clearTimeout(entry.timer);
        this.send({ type: "publisher-peer-connected", targetConnectionId: viewerId, negotiationId });
        this.onConnected();
      } else if (["failed", "closed"].includes(peer.connectionState)) this.closeViewer(viewerId);
    };
    try {
      const offer = await peer.createOffer();
      if (!current()) return;
      await peer.setLocalDescription(offer);
      if (options && (options.maxVideoBitrate || options.maxFramerate)) await applyVideoSenderLimits(peer, options);
      if (current()) this.send({ type: "offer", targetConnectionId: viewerId, negotiationId, focusToken, payload: offer });
    } catch (error) {
      if (current()) {
        liveScreenMediaDiagnostic("publisher-offer", error);
        this.closeViewer(viewerId);
      }
    }
  }

  async answer(viewerId: string, negotiationId: string, payload: RTCSessionDescriptionInit, valid: () => boolean) {
    const entry = this.entries.get(viewerId);
    if (!valid() || !entry || entry.negotiationId !== negotiationId || entry.addingAnswer || entry.peer.remoteDescription) return;
    entry.addingAnswer = true;
    const current = () => valid() && this.entries.get(viewerId) === entry;
    try {
      await entry.peer.setRemoteDescription(payload);
      if (!current()) return;
      const candidates = entry.pendingIce.splice(0);
      for (const candidate of candidates) {
        if (!current()) return;
        await this.addIce(entry, candidate, current);
      }
    } catch (error) {
      if (current()) {
        liveScreenMediaDiagnostic("publisher-answer", error);
        this.closeViewer(viewerId);
      }
    } finally { entry.addingAnswer = false; }
  }

  private async addIce(entry: PublisherNegotiation, candidate: RTCIceCandidateInit, current: () => boolean) {
    try { await entry.peer.addIceCandidate(candidate); }
    catch (error) {
      if (current() && !entry.iceErrorLogged) {
        entry.iceErrorLogged = true;
        liveScreenMediaDiagnostic("publisher-add-ice", error);
      }
    }
  }

  ice(viewerId: string, negotiationId: string, candidate: RTCIceCandidateInit, valid: () => boolean) {
    const entry = this.entries.get(viewerId);
    if (!valid() || !entry || entry.negotiationId !== negotiationId) return;
    const current = () => valid() && this.entries.get(viewerId) === entry;
    if (entry.peer.remoteDescription) void this.addIce(entry, candidate, current);
    else if (entry.pendingIce.length < 128) entry.pendingIce.push(candidate);
  }
}
