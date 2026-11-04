export const ENTIRE_SCREEN_REQUIRED_MESSAGE =
  "Bạn phải chia sẻ Toàn bộ màn hình (Entire Screen). Không được chọn tab hoặc cửa sổ riêng.";

export const DISPLAY_SURFACE_UNAVAILABLE_MESSAGE =
  "Trình duyệt không xác minh được nguồn chia sẻ. Vui lòng dùng Chrome/Edge mới và chọn Toàn bộ màn hình.";

type DisplaySurface = "monitor" | "window" | "browser" | string;

export function readDisplaySurface(track: MediaStreamTrack): DisplaySurface | undefined {
  const settings = track.getSettings() as MediaTrackSettings & { displaySurface?: DisplaySurface };
  const surface = settings.displaySurface;
  return typeof surface === "string" && surface.length > 0 ? surface : undefined;
}

export function isEntireScreenDisplaySurface(surface: DisplaySurface | undefined): boolean {
  return surface === "monitor";
}

export function stopMediaStream(stream: MediaStream | null | undefined) {
  for (const track of stream?.getTracks() ?? []) {
    track.onended = null;
    track.stop();
  }
}

export type EntireScreenCaptureResult =
  | { ok: true; stream: MediaStream }
  | { ok: false; reason: "invalid-surface" | "surface-unknown" | "no-video-track" };

export function validateEntireScreenStream(stream: MediaStream): EntireScreenCaptureResult {
  const track = stream.getVideoTracks()[0];
  if (!track) {
    stopMediaStream(stream);
    return { ok: false, reason: "no-video-track" };
  }
  const surface = readDisplaySurface(track);
  if (!surface) {
    stopMediaStream(stream);
    return { ok: false, reason: "surface-unknown" };
  }
  if (!isEntireScreenDisplaySurface(surface)) {
    stopMediaStream(stream);
    return { ok: false, reason: "invalid-surface" };
  }
  return { ok: true, stream };
}

export async function requestEntireScreenDisplayMedia(): Promise<MediaStream> {
  const constraints: DisplayMediaStreamOptions = {
    video: {
      displaySurface: "monitor",
    } as MediaTrackConstraints,
    audio: false,
  };
  return navigator.mediaDevices.getDisplayMedia(constraints);
}

export async function captureEntireScreenDisplayMedia(): Promise<EntireScreenCaptureResult> {
  const stream = await requestEntireScreenDisplayMedia();
  return validateEntireScreenStream(stream);
}
