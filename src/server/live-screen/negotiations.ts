import { randomUUID } from "node:crypto";
import { LIVE_SCREEN_NEGOTIATION_TIMEOUT_MS } from "@/lib/live-screen-negotiation";

export type SignalingNegotiation = {
  publisherId: string;
  viewerId: string;
  focusToken: string;
  id: string;
  requestedAt: number;
  connected: boolean;
};

/** Single process, like the existing pinned signaling connection registry. */
export class LiveScreenSignalingNegotiations {
  private readonly active = new Map<string, SignalingNegotiation>();
  get(publisherId: string, viewerId: string) {
    const entry = this.active.get(viewerId);
    return entry?.publisherId === publisherId ? entry : undefined;
  }
  request(publisherId: string, viewerId: string, focusToken: string, restartId?: string) {
    const previous = this.active.get(viewerId);
    if (previous && previous.publisherId !== publisherId) return null;
    if (restartId && previous?.id !== restartId) return null;
    if (previous && !restartId && (previous.connected || Date.now() - previous.requestedAt < LIVE_SCREEN_NEGOTIATION_TIMEOUT_MS)) return null;
    const next: SignalingNegotiation = { publisherId, viewerId, focusToken, id: randomUUID(), requestedAt: Date.now(), connected: false };
    this.active.set(viewerId, next);
    return next;
  }
  removeViewer(viewerId: string) {
    for (const [key, entry] of this.active) if (entry.viewerId === viewerId) this.active.delete(key);
  }
  removePublisher(publisherId: string) {
    for (const [key, entry] of this.active) if (entry.publisherId === publisherId) this.active.delete(key);
  }
}
