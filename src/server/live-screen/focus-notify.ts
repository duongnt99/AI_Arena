import { createHmac } from "node:crypto";
import { getEnv } from "@/config/env";
import { signalingPresentationFocusRefreshInProcess } from "@/server/live-screen/signaling-focus-bridge";

export type FocusNotifySource = "pitch" | "emergency-hide" | "step-pitch" | "manual";

export function liveScreenFocusNotifyToken(): string {
  const secret = getEnv().AUTH_SECRET;
  return createHmac("sha256", secret).update("live-screen-focus-notify-v1").digest("hex");
}

function signalingNotifyUrl(): string {
  return process.env.LIVE_SCREEN_SIGNALING_NOTIFY_URL?.trim() || "http://127.0.0.1:3000/api/internal/live-screen/focus-notify";
}

export type FocusNotifyResult =
  | { ok: true; via: "in-process" | "http"; durationMs: number }
  | { ok: false; via: "none"; durationMs: number; error: string };

/**
 * Push presentation focus to all signaling viewers after DB commit.
 * Works from any app replica by HTTP to the pinned signaling instance (default :3000).
 */
export async function notifyPresentationFocusRefresh(
  contestSessionId: string,
  meta?: { traceId?: string; source?: FocusNotifySource },
): Promise<FocusNotifyResult> {
  const started = Date.now();
  const traceId = meta?.traceId ?? `focus-${started}`;
  const logBase = { traceId, contestSessionId, source: meta?.source ?? "manual" };

  const inProcess = signalingPresentationFocusRefreshInProcess();
  if (inProcess) {
    try {
      await inProcess(contestSessionId);
      const durationMs = Date.now() - started;
      console.info("[live-screen-trace]", JSON.stringify({ ...logBase, phase: "signaling-notify", via: "in-process", durationMs }));
      return { ok: true, via: "in-process", durationMs };
    } catch (error) {
      const durationMs = Date.now() - started;
      const message = error instanceof Error ? error.message : String(error);
      console.error("[live-screen-trace]", JSON.stringify({ ...logBase, phase: "signaling-notify-failed", via: "in-process", durationMs, message }));
      return { ok: false, via: "none", durationMs, error: message };
    }
  }

  try {
    const response = await fetch(signalingNotifyUrl(), {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${liveScreenFocusNotifyToken()}`,
      },
      body: JSON.stringify({ contestSessionId, traceId, source: meta?.source }),
      signal: AbortSignal.timeout(8_000),
    });
    const durationMs = Date.now() - started;
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      console.error("[live-screen-trace]", JSON.stringify({ ...logBase, phase: "signaling-notify-failed", via: "http", durationMs, status: response.status }));
      return { ok: false, via: "none", durationMs, error: text || `HTTP ${response.status}` };
    }
    console.info("[live-screen-trace]", JSON.stringify({ ...logBase, phase: "signaling-notify", via: "http", durationMs }));
    return { ok: true, via: "http", durationMs };
  } catch (error) {
    const durationMs = Date.now() - started;
    const message = error instanceof Error ? error.message : String(error);
    console.error("[live-screen-trace]", JSON.stringify({ ...logBase, phase: "signaling-notify-failed", via: "http", durationMs, message }));
    return { ok: false, via: "none", durationMs, error: message };
  }
}
