import { publisherSharingStatus, shouldRequestOfferForPublisherStatus } from "@/lib/live-screen-viewer-shared";

export const LIVE_SCREEN_RECONCILE_DELAYS_MS = [1000, 2000, 4000, 8000];
export const LIVE_SCREEN_NEGOTIATE_TIMEOUT_MS = 12_000;

export type ReconcileMediaPhase =
  | "WAITING_FOR_TARGET"
  | "WAITING_FOR_WS"
  | "WAITING_FOR_PUBLISHER"
  | "NEGOTIATING"
  | "CONNECTED"
  | "RECOVERING";

export type ReconcileMediaAction =
  | { type: "none" }
  | { type: "request_offer" }
  | { type: "recover_peer" };

export function reconcileMediaConnection(input: {
  mediaEnabled: boolean;
  desiredRegistrationId: string | null;
  wsConnected: boolean;
  publisherStatus: string;
  hasPeer: boolean;
  hasMediaStream: boolean;
  mediaReady?: boolean;
  peerConnectionState: RTCPeerConnectionState | null;
  negotiateStartedAt: number | null;
  now: number;
}): ReconcileMediaAction {
  if (!input.mediaEnabled || !input.desiredRegistrationId) {
    return { type: "none" };
  }
  if (!input.wsConnected) {
    return { type: "none" };
  }
  const status = input.publisherStatus.toLowerCase();
  if (!publisherSharingStatus(status)) {
    return { type: "none" };
  }
  if ((input.mediaReady ?? input.hasMediaStream) && input.peerConnectionState === "connected") {
    return { type: "none" };
  }

  const peerBroken =
    input.peerConnectionState != null &&
    ["failed", "closed"].includes(input.peerConnectionState);
  const staleNegotiation =
    input.negotiateStartedAt != null &&
    input.now - input.negotiateStartedAt > LIVE_SCREEN_NEGOTIATE_TIMEOUT_MS &&
    !(input.mediaReady ?? input.hasMediaStream);

  if (peerBroken || staleNegotiation) {
    return { type: "recover_peer" };
  }

  // An in-flight peer owns its negotiation/first-frame deadlines. Presence and
  // reconcile events must not restart it while SDP, ICE or decode are pending.
  if (input.hasPeer && input.negotiateStartedAt != null) return { type: "none" };

  if (
    shouldRequestOfferForPublisherStatus(status, input.hasPeer, input.hasMediaStream)
  ) {
    return { type: "request_offer" };
  }

  if (input.hasPeer && !input.hasMediaStream) {
    return { type: "request_offer" };
  }

  return { type: "none" };
}
