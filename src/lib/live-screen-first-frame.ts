import { liveScreenMediaDiagnostic } from "@/lib/live-screen-negotiation";

/** Observes actual display/decode readiness, never track arrival alone. */
export function observeLiveScreenFirstFrame(video: HTMLVideoElement, stream: MediaStream, onFrame: () => void) {
  let cancelled = false;
  let delivered = false;
  let callbackId: number | undefined;
  const ready = () => {
    if (cancelled || delivered || video.srcObject !== stream) return;
    delivered = true;
    onFrame();
  };
  const fallback = () => {
    if (video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) ready();
  };
  video.srcObject = stream;
  if (typeof video.requestVideoFrameCallback === "function") {
    callbackId = video.requestVideoFrameCallback(ready);
  } else {
    video.addEventListener("playing", fallback);
    video.addEventListener("loadeddata", fallback);
  }
  void video.play().then(() => {
    if (typeof video.requestVideoFrameCallback !== "function") fallback();
  }).catch((error) => {
    if (!cancelled) liveScreenMediaDiagnostic("video-play", error);
  });
  return () => {
    cancelled = true;
    if (callbackId !== undefined && typeof video.cancelVideoFrameCallback === "function") video.cancelVideoFrameCallback(callbackId);
    video.removeEventListener("playing", fallback);
    video.removeEventListener("loadeddata", fallback);
    if (video.srcObject === stream) video.srcObject = null;
  };
}
