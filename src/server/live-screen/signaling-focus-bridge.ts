type FocusRefreshFn = (contestSessionId: string) => Promise<void>;

const GLOBAL_KEY = "__aiArenaLiveScreenPresentationFocusRefresh";

function readGlobal(): FocusRefreshFn | null {
  const value = (globalThis as Record<string, unknown>)[GLOBAL_KEY];
  return typeof value === "function" ? (value as FocusRefreshFn) : null;
}

/**
 * Registered from `attachLiveScreenSignaling`. Must use `globalThis` so Next.js route
 * chunks and `arena-server.cjs` share one hook (duplicate module instances otherwise → 503).
 */
export function registerSignalingPresentationFocusRefresh(fn: FocusRefreshFn) {
  (globalThis as Record<string, unknown>)[GLOBAL_KEY] = fn;
}

export function signalingPresentationFocusRefreshInProcess() {
  return readGlobal();
}
