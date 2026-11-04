export const LIVE_SCREEN_THUMBNAIL_UPLOAD_INTERVAL_MS = 45_000;

export function liveScreenThumbnailImageUrl(contestSessionId: string, registrationId: string) {
  return `/api/live-screen/thumbnails/${contestSessionId}/${registrationId}`;
}

export async function uploadLiveScreenThumbnail(contestSessionId: string, blob: Blob) {
  const formData = new FormData();
  formData.append("contestSessionId", contestSessionId);
  formData.append("file", blob, "thumbnail.jpg");
  const response = await fetch("/api/live-screen/thumbnail", {
    method: "POST",
    body: formData,
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "Không thể tải thumbnail lên.");
  }
  return (await response.json()) as { updatedAt: string };
}

export async function deleteLiveScreenThumbnail(contestSessionId: string) {
  await fetch("/api/live-screen/thumbnail", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contestSessionId }),
  }).catch(() => undefined);
}

export async function fetchLiveScreenThumbnailMeta(contestSessionId: string, registrationId: string) {
  const response = await fetch(
    `/api/live-screen/thumbnails/${contestSessionId}/${registrationId}?meta=1`,
    { cache: "no-store" },
  );
  if (!response.ok) return null;
  return (await response.json()) as { updatedAt: string | null; stale: boolean };
}
