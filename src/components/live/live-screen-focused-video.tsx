"use client";

import { LiveScreenVideo } from "@/components/live/live-screen-video";
import { Badge } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import {
  useLiveScreenMedia,
  useLiveScreenPresence,
} from "@/components/live/live-screen-monitor-provider";

function venueWaitingMessage(competitorName: string | undefined, publisherStatus: string) {
  const status = publisherStatus.toLowerCase();
  if (status === "stopped") return "Publisher đã dừng chia sẻ";
  if (competitorName) return `Đang chờ ${competitorName} chia sẻ màn hình...`;
  return "Chờ luồng HD";
}

export function LiveScreenFocusedVideo({
  competitorName,
  registrationId,
  variant = "admin",
  className,
}: {
  competitorName?: string;
  registrationId?: string;
  variant?: "admin" | "venue" | "overlay";
  className?: string;
}) {
  const { stream, ready, markMediaReady, recovering, wsState } = useLiveScreenMedia();
  const { presence } = useLiveScreenPresence(registrationId ?? "");
  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-slate-950",
        className,
        variant === "venue" && "border-white/10",
      )}
    >
      {competitorName ? (
        <div
          className={cn(
            "flex items-center justify-between border-b px-3 py-2 text-white",
            variant === "admin" && "border-slate-800 bg-slate-900",
          )}
        >
          <p className="truncate text-sm font-semibold">{competitorName}</p>
          <Badge tone={ready ? "green" : recovering ? "gold" : "slate"} className="text-[10px]">
            {ready ? "Viewer live" : recovering ? "Đang kết nối…" : wsState === "connected" ? "Chờ media" : "WS…"}
          </Badge>
        </div>
      ) : null}
      <div className="relative flex aspect-video items-center justify-center bg-black text-xs text-slate-400">
        <LiveScreenVideo stream={stream} ready={ready} onFirstFrame={markMediaReady} className="absolute inset-0 h-full w-full object-contain" />
        {!ready ? (
          <p className="px-3 text-center">
            {recovering
              ? "Đang kết nối lại luồng…"
              : variant === "venue"
                ? venueWaitingMessage(
                    competitorName,
                    registrationId ? presence.status : "idle",
                  )
                : competitorName
                  ? `Đang chờ ${competitorName} chia sẻ màn hình...`
                  : "Chờ luồng HD"}
          </p>
        ) : null}
      </div>
    </div>
  );
}
