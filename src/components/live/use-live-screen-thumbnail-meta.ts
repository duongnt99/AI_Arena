"use client";

import { useEffect, useState } from "react";
import { fetchLiveScreenThumbnailMeta } from "@/lib/live-screen-thumbnail-client";

export function useLiveScreenThumbnailMeta(
  contestSessionId: string,
  registrationId: string,
  enabled: boolean,
  pollMs = 15_000,
) {
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [stale, setStale] = useState(true);

  useEffect(() => {
    if (!enabled) {
      setUpdatedAt(null);
      setStale(true);
      return;
    }
    let cancelled = false;
    const load = () =>
      fetchLiveScreenThumbnailMeta(contestSessionId, registrationId).then((meta) => {
        if (cancelled || !meta) return;
        setUpdatedAt(meta.updatedAt);
        setStale(meta.stale);
      });
    load();
    const id = setInterval(load, pollMs);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [contestSessionId, registrationId, enabled, pollMs]);

  return { updatedAt, stale };
}

export function formatThumbnailAgeSeconds(updatedAt: string | null) {
  if (!updatedAt) return null;
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(updatedAt).getTime()) / 1000));
  return seconds;
}
