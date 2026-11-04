import { NextResponse } from "next/server";
import { z } from "zod";
import { liveScreenFocusNotifyToken, type FocusNotifySource } from "@/server/live-screen/focus-notify";
import { signalingPresentationFocusRefreshInProcess } from "@/server/live-screen/signaling-focus-bridge";

const bodySchema = z.object({
  contestSessionId: z.string().min(1),
  traceId: z.string().optional(),
  source: z.enum(["pitch", "emergency-hide", "step-pitch", "manual"]).optional(),
});

export async function POST(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || token !== liveScreenFocusNotifyToken()) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }

  let parsed: z.infer<typeof bodySchema>;
  try {
    parsed = bodySchema.parse(await request.json());
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
  }

  const refresh = signalingPresentationFocusRefreshInProcess();
  if (!refresh) {
    return NextResponse.json({ ok: false, error: "Signaling not available on this replica" }, { status: 503 });
  }

  const started = Date.now();
  try {
    await refresh(parsed.contestSessionId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Refresh failed";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }

  const durationMs = Date.now() - started;
  console.info(
    "[live-screen-trace]",
    JSON.stringify({
      traceId: parsed.traceId ?? `focus-${started}`,
      contestSessionId: parsed.contestSessionId,
      source: (parsed.source ?? "manual") as FocusNotifySource,
      phase: "signaling-notify-handled",
      durationMs,
    }),
  );

  return NextResponse.json({ ok: true, durationMs });
}
