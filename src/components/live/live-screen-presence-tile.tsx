"use client";

import { memo } from "react";
import { Badge } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { useLiveScreenPresence } from "@/components/live/live-screen-monitor-provider";
import { liveScreenThumbnailImageUrl } from "@/lib/live-screen-thumbnail-client";
import {
  formatThumbnailAgeSeconds,
  useLiveScreenThumbnailMeta,
} from "@/components/live/use-live-screen-thumbnail-meta";

function publisherSharing(status: string) {
  const s = status.toLowerCase();
  return s === "active" || s === "reconnecting" || s === "connecting";
}

function presenceLabel(status: string) {
  const s = status.toLowerCase();
  if (s === "stopped") return "Đã dừng";
  if (s === "idle") return "Chưa chia sẻ";
  if (s === "active") return "Đang chia sẻ";
  if (publisherSharing(s)) return "Publisher online";
  return s;
}

export const LiveScreenPresenceTile = memo(function LiveScreenPresenceTile({
  registrationId,
  competitorName,
  label,
  focused,
  variant = "admin",
  className,
  placeholder,
  contestSessionId,
  showThumbnail = false,
}: {
  registrationId: string;
  competitorName: string;
  label?: string;
  focused: boolean;
  variant?: "admin" | "venue" | "overlay";
  className?: string;
  placeholder?: string;
  contestSessionId?: string;
  showThumbnail?: boolean;
}) {
  const { presence, wsState } = useLiveScreenPresence(registrationId);
  const thumbnailEnabled = showThumbnail && Boolean(contestSessionId) && !focused;
  const { updatedAt, stale } = useLiveScreenThumbnailMeta(
    contestSessionId ?? "",
    registrationId,
    thumbnailEnabled,
  );
  const ageSeconds = formatThumbnailAgeSeconds(updatedAt);
  const thumbnailSrc =
    thumbnailEnabled && updatedAt && !stale && contestSessionId
      ? `${liveScreenThumbnailImageUrl(contestSessionId, registrationId)}?v=${encodeURIComponent(updatedAt)}`
      : null;
  const wsLabel = wsState === "connected" ? "WS OK" : wsState === "connecting" ? "WS…" : "WS mất";

  return (
    <div
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border",
        variant === "venue" ? "border-slate-300 bg-white shadow-md" : "border-slate-800 bg-slate-950",
        className,
      )}
    >
      <div
        className={cn(
          "flex items-center justify-between gap-2 border-b px-3 py-2",
          variant === "venue" && "border-slate-200 bg-slate-50 text-[#0b1f3a]",
          variant === "admin" && "border-slate-800 bg-slate-900 text-white",
          variant === "overlay" && "text-white",
        )}
      >
        <div className="min-w-0">
          {label ? <p className="text-[10px] uppercase tracking-wide text-slate-400">{label}</p> : null}
          <p className="truncate text-sm font-semibold" title={competitorName}>{competitorName}</p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1">
          {focused ? (
            <Badge tone="blue" className="text-[10px]">Focus HD</Badge>
          ) : (
            <Badge tone={wsState === "connected" ? "slate" : "gold"} className="text-[10px]">{wsLabel}</Badge>
          )}
          <Badge
            tone={presence.status === "active" ? "green" : publisherSharing(presence.status) ? "blue" : "slate"}
            className="text-[10px]"
          >
            {presenceLabel(presence.status)}
          </Badge>
        </div>
      </div>
      <div
        className={cn(
          "relative flex aspect-video items-center justify-center text-xs",
          variant === "venue" ? "bg-slate-100 text-slate-600" : "bg-black text-slate-400",
        )}
      >
        {thumbnailSrc ? (
          <>
            <img src={thumbnailSrc} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <p className="absolute bottom-2 left-2 rounded bg-black/55 px-2 py-0.5 text-[10px] text-white">
              Cập nhật {ageSeconds ?? 0} giây trước
            </p>
          </>
        ) : (
          <p className="px-3 text-center">
            {variant === "venue"
              ? focused
                ? "Đội pitch / focus"
                : "Trạng thái chia sẻ"
              : focused
                ? (placeholder ?? "Luồng HD ở ô focus / theater")
                : "Chỉ trạng thái — chọn để xem HD"}
          </p>
        )}
      </div>
    </div>
  );
});
