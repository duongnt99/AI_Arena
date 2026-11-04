"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { LiveScreenVideo } from "@/components/live/live-screen-video";
import { Badge } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import {
  LiveScreenSingleViewerManager,
  type SingleViewerSnapshot,
} from "@/lib/live-screen-single-viewer-manager";
import { publisherSharingStatus } from "@/lib/live-screen-viewer-shared";

export type LiveScreenTileTarget = {
  registrationId: string;
  competitorName: string;
  preferredParticipantId: string;
  preferredParticipantName: string;
  label?: string;
};

function viewerStatusLabel(params: {
  publisherStatus: string;
  viewerLive: boolean;
  wsState: SingleViewerSnapshot["wsState"];
  recovering: boolean;
}) {
  const pub = params.publisherStatus.toLowerCase();
  if (pub === "stopped") return "Publisher đã dừng";
  if (pub === "idle") return "Chưa chia sẻ";
  if (params.viewerLive) return "Viewer live";
  if (params.recovering || params.wsState !== "connected") return "Viewer đang kết nối lại";
  if (publisherSharingStatus(pub)) return "Publisher online — chờ media";
  return "Chưa chia sẻ";
}

export function LiveScreenViewerTile({
  contestSessionId,
  target,
  subscribeMedia,
  variant = "admin",
  className,
  onStatusChange,
}: {
  contestSessionId: string;
  target: LiveScreenTileTarget;
  subscribeMedia: boolean;
  variant?: "admin" | "overlay" | "venue";
  className?: string;
  onStatusChange?: (status: string) => void;
}) {
  const manager = useMemo(
    () =>
      new LiveScreenSingleViewerManager(contestSessionId, {
        registrationId: target.registrationId,
        preferredParticipantId: target.preferredParticipantId,
        preferredParticipantName: target.preferredParticipantName,
      }, false),
    [contestSessionId, target.registrationId, target.preferredParticipantId, target.preferredParticipantName],
  );

  const snapshot = useSyncExternalStore(
    (listener) => manager.subscribe(listener),
    () => manager.getSnapshot(),
    () => manager.getSnapshot(),
  );

  useEffect(() => {
    const removeHandlers = manager.start();
    return () => {
      removeHandlers?.();
      manager.dispose();
    };
  }, [manager]);

  useEffect(() => {
    manager.setSubscribeMedia(subscribeMedia);
  }, [manager, subscribeMedia]);

  useEffect(() => {
    onStatusChange?.(snapshot.publisherStatus);
  }, [onStatusChange, snapshot.publisherStatus]);

  const markMediaReady = useCallback((stream: MediaStream) => manager.markMediaReady(stream), [manager]);
  const viewerLive = snapshot.mediaReady;
  const wsLabel =
    snapshot.wsState === "connected" ? "WS OK" : snapshot.wsState === "connecting" ? "WS…" : "WS mất";

  return (
    <div className={cn("flex flex-col overflow-hidden rounded-xl border bg-slate-950", className, variant === "overlay" && "border-white/20", variant === "venue" && "border-white/10")}>
      <div className={cn("flex items-center justify-between gap-2 border-b px-3 py-2 text-white", variant === "admin" && "border-slate-800 bg-slate-900")}>
        <div className="min-w-0">
          {target.label ? <p className="text-[10px] uppercase tracking-wide text-slate-400">{target.label}</p> : null}
          <p className="truncate text-sm font-semibold" title={target.competitorName}>{target.competitorName}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          <Badge tone={snapshot.wsState === "connected" ? "blue" : snapshot.wsState === "disconnected" ? "red" : "gold"} className="text-[10px]">
            {wsLabel}
          </Badge>
          <Badge tone={viewerLive ? "green" : snapshot.recovering ? "gold" : publisherSharingStatus(snapshot.publisherStatus) ? "blue" : "slate"} className="text-[10px]">
            {viewerStatusLabel({
              publisherStatus: snapshot.publisherStatus,
              viewerLive,
              wsState: snapshot.wsState,
              recovering: snapshot.recovering,
            })}
          </Badge>
        </div>
      </div>
      <div className="relative flex aspect-video items-center justify-center bg-black text-xs text-slate-400">
        <LiveScreenVideo stream={snapshot.mediaStream} ready={viewerLive} onFirstFrame={markMediaReady} className="absolute inset-0 h-full w-full object-contain" />
        {!viewerLive ? (
          <p className="px-3 text-center">
            {subscribeMedia
              ? snapshot.recovering
                ? "Đang kết nối lại luồng…"
                : `Chờ ${target.preferredParticipantName}`
              : "Chọn để xem luồng HD"}
          </p>
        ) : null}
      </div>
    </div>
  );
}
