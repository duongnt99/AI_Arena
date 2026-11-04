"use client";

import { useEffect, useRef } from "react";
import { observeLiveScreenFirstFrame } from "@/lib/live-screen-first-frame";

export function LiveScreenVideo({ stream, ready, onFirstFrame, className = "" }: {
  stream: MediaStream | null;
  ready: boolean;
  onFirstFrame: (stream: MediaStream) => void;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || !stream) return;
    return observeLiveScreenFirstFrame(video, stream, () => onFirstFrame(stream));
  }, [stream, onFirstFrame]);
  return <video ref={ref} autoPlay playsInline muted className={className} style={{ opacity: ready ? 1 : 0 }} aria-hidden={!ready} />;
}
