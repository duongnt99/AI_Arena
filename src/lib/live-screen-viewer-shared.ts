export const LIVE_SCREEN_MIN_OFFER_INTERVAL_MS = 800;
export const LIVE_SCREEN_MAX_RECONNECT_DELAY_MS = 30_000;

export function publisherSharingStatus(status: string): boolean {
  const s = status.toLowerCase();
  return s === "active" || s === "reconnecting" || s === "connecting";
}

/** Request a fresh WebRTC offer when publisher is sharing or coming online. */
export function shouldRequestOfferForPublisherStatus(
  status: string,
  hasPeer: boolean,
  hasMediaStream = false,
): boolean {
  if (!publisherSharingStatus(status)) return false;
  if (!hasPeer) return true;
  if (!hasMediaStream) return true;
  return false;
}
