import { liveScreenWebSocketUrl } from "@/lib/live-screen-client";

export type LiveScreenPresentationFocus = {
  contestSessionId: string;
  presentationParticipantId: string | null;
  focusRegistrationId: string | null;
  hiddenRegistrationIds: string[];
};

type Listener = (focus: LiveScreenPresentationFocus) => void;
const listeners = new Set<Listener>();
const revisions = new Map<string, number>();
const latest = new Map<string, LiveScreenPresentationFocus>();
const latestFocusSeq = new Map<string, number>();
const senders = new Map<string, Set<(message: Record<string, unknown>) => boolean>>();

export function liveScreenFocusRevision(contestSessionId: string) { return revisions.get(contestSessionId) ?? 0; }
export function latestLiveScreenFocus(contestSessionId: string) { return latest.get(contestSessionId); }

export function subscribeLiveScreenFocus(listener: Listener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function receiveLiveScreenFocus(message: Record<string, unknown>, expectedSessionId: string) {
  if (message.contestSessionId !== expectedSessionId) return;
  if (message.presentationParticipantId !== null && typeof message.presentationParticipantId !== "string") return;
  if (message.focusRegistrationId !== null && typeof message.focusRegistrationId !== "string") return;
  const incomingSeq = typeof message.focusSeq === "number" ? message.focusSeq : null;
  const appliedSeq = latestFocusSeq.get(expectedSessionId) ?? 0;
  if (incomingSeq !== null && incomingSeq < appliedSeq) return;
  if (incomingSeq !== null) latestFocusSeq.set(expectedSessionId, incomingSeq);
  const focus: LiveScreenPresentationFocus = {
    contestSessionId: expectedSessionId,
    presentationParticipantId: message.presentationParticipantId as string | null,
    focusRegistrationId: message.focusRegistrationId as string | null,
    hiddenRegistrationIds: Array.isArray(message.hiddenRegistrationIds) ? message.hiddenRegistrationIds.filter((id): id is string => typeof id === "string") : [],
  };
  revisions.set(expectedSessionId, liveScreenFocusRevision(expectedSessionId) + 1);
  latest.set(expectedSessionId, focus);
  for (const listener of listeners) listener(focus);
}

export function registerLiveScreenFocusSender(contestSessionId: string, send: (message: Record<string, unknown>) => boolean) {
  const set = senders.get(contestSessionId) ?? new Set();
  set.add(send);
  senders.set(contestSessionId, set);
  return () => {
    set.delete(send);
    if (!set.size) senders.delete(contestSessionId);
  };
}

/** Called only after a successful HTTP pitch action. WS reads committed DB state;
 * it cannot set presentation focus. Same-origin WS always uses the pinned path,
 * even when the action was handled by another HTTP replica.
 */
export function requestLiveScreenFocusRefresh(contestSessionId: string) {
  try {
    const message = { type: "presentation-focus-refresh", contestSessionId };
    for (const send of senders.get(contestSessionId) ?? []) if (send(message)) return;
    // Control room may have no viewer. Use a short-lived authenticated notifier,
    // without registering a media subscription or creating a PeerConnection.
    const socket = new WebSocket(liveScreenWebSocketUrl("/api/live-screen/socket"));
    const timeout = setTimeout(() => socket.close(), 5_000);
    socket.onmessage = (event) => {
      let payload: Record<string, unknown>;
      try { payload = JSON.parse(String(event.data)) as Record<string, unknown>; } catch { return; }
      if (payload.type === "connected") socket.send(JSON.stringify(message));
      if (payload.type === "presentation-focus-refreshed" || payload.type === "error") socket.close();
    };
    socket.onclose = () => clearTimeout(timeout);
    socket.onerror = () => socket.close();
  } catch { /* HTTP succeeded; polling reconciles when notification is unavailable. */ }
}
