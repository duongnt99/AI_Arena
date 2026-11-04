"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MonitorUp, RefreshCw, Square } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import {
  liveScreenWebSocketUrl,
  loadLiveScreenConfig,
  shouldIgnorePublisherSignalingMessage,
  vietnameseShareError,
  type LiveScreenConfig,
} from "@/lib/live-screen-client";
import {
  captureEntireScreenDisplayMedia,
  DISPLAY_SURFACE_UNAVAILABLE_MESSAGE,
  ENTIRE_SCREEN_REQUIRED_MESSAGE,
  stopMediaStream,
} from "@/lib/display-media-capture";
import { captureLiveScreenThumbnailBlob } from "@/lib/live-screen-thumbnail-capture";
import {
  deleteLiveScreenThumbnail,
  LIVE_SCREEN_THUMBNAIL_UPLOAD_INTERVAL_MS,
  uploadLiveScreenThumbnail,
} from "@/lib/live-screen-thumbnail-client";

import { LiveScreenPublisherPeers } from "@/lib/live-screen-negotiation";

const DUEL_SCREEN_MAX_BITRATE = 2_500_000;
const DUEL_SCREEN_MAX_FRAMERATE = 15;

export type ShareStatus = "idle" | "connecting" | "sharing" | "disconnected" | "reconnecting" | "stopped";

const LABELS: Record<ShareStatus, string> = {
  idle: "Chưa chia sẻ",
  connecting: "Đang kết nối",
  sharing: "Đang chia sẻ màn hình",
  disconnected: "Mất kết nối",
  reconnecting: "Đang kết nối lại",
  stopped: "Đã dừng",
};

export function ParticipantScreenShare({
  contestSessionId,
  canShare,
  duelMode = false,
  onStatusChange,
  onStreamChange,
}: {
  contestSessionId: string;
  canShare: boolean;
  /** Live Duel (CK-V3) only: camera is handled by a separate panel, and text clarity is prioritised. */
  duelMode?: boolean;
  onStatusChange?: (status: ShareStatus) => void;
  onStreamChange?: (stream: MediaStream | null) => void;
}) {
  const [status, setStatus] = useState<ShareStatus>("idle");
  const [slot, setSlot] = useState<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const duelModeRef = useRef(duelMode);
  const onStatusChangeRef = useRef(onStatusChange);
  const onStreamChangeRef = useRef(onStreamChange);
  useEffect(() => {
    onStatusChangeRef.current = onStatusChange;
    onStreamChangeRef.current = onStreamChange;
    duelModeRef.current = duelMode;
  }, [onStatusChange, onStreamChange, duelMode]);
  useEffect(() => {
    onStatusChangeRef.current?.(status);
  }, [status]);
  const socketRef = useRef<WebSocket | null>(null);
  const configRef = useRef<LiveScreenConfig | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const peersRef = useRef<LiveScreenPublisherPeers | null>(null);
  const connectionGenerationRef = useRef(0);
  const connectingRef = useRef(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const registrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reconnectAttemptsRef = useRef(0);
  const intentionallyStoppedRef = useRef(false);
  const connectRef = useRef<() => Promise<void>>(async () => undefined);

  const closePeers = useCallback(() => {
    peersRef.current?.close();
  }, []);

  const cleanup = useCallback((stopTracks: boolean) => {
    connectionGenerationRef.current += 1;
    connectingRef.current = false;
    if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    if (registrationTimerRef.current) clearTimeout(registrationTimerRef.current);
    registrationTimerRef.current = null;
    reconnectTimerRef.current = null;
    heartbeatRef.current = null;
    closePeers();
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket) {
      socket.onopen = null;
      socket.onmessage = null;
      socket.onclose = null;
      socket.onerror = null;
      if (socket.readyState <= WebSocket.OPEN) socket.close();
    }
    if (stopTracks) {
      for (const track of streamRef.current?.getTracks() ?? []) {
        track.onended = null;
        track.stop();
      }
      streamRef.current = null;
      onStreamChangeRef.current?.(null);
    }
  }, [closePeers]);

  const send = useCallback((message: Record<string, unknown>) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) {
      socketRef.current.send(JSON.stringify(message));
    }
  }, []);

  const createOfferForViewer = useCallback(async (viewerConnectionId: string, negotiationId: string, focusToken: string, valid: () => boolean) => {
    const stream = streamRef.current;
    const config = configRef.current;
    if (!stream || !config || !valid()) return;
    if (!peersRef.current) peersRef.current = new LiveScreenPublisherPeers(send, () => {
      if (streamRef.current) setStatus("sharing");
    });
    await peersRef.current.offer(
      viewerConnectionId,
      negotiationId,
      focusToken,
      stream,
      { iceServers: config.iceServers },
      valid,
      // Live Duel only: the screen goes to two viewers (operator + stage), so cap the uplink per viewer.
      duelModeRef.current ? { maxVideoBitrate: DUEL_SCREEN_MAX_BITRATE, maxFramerate: DUEL_SCREEN_MAX_FRAMERATE } : undefined,
    );
  }, [send]);

  const connect = useCallback(async () => {
    if (!streamRef.current || intentionallyStoppedRef.current || connectingRef.current || (socketRef.current && socketRef.current.readyState <= WebSocket.OPEN)) return;
    connectingRef.current = true;
    const generation = ++connectionGenerationRef.current;
    const validGeneration = () => generation === connectionGenerationRef.current && !intentionallyStoppedRef.current && Boolean(streamRef.current);
    closePeers();
    try {
      const config = configRef.current ?? (await loadLiveScreenConfig());
      if (!validGeneration()) return;
      configRef.current = config;
      const socket = new WebSocket(liveScreenWebSocketUrl(config.websocketPath));
      socketRef.current = socket;
      const current = () => validGeneration() && socketRef.current === socket;
      registrationTimerRef.current = setTimeout(() => { if (current()) socket.close(); }, 8_000);
      socket.onmessage = (event) => {
        if (!current()) return;
        let message: Record<string, unknown>;
        try { message = JSON.parse(String(event.data)) as Record<string, unknown>; } catch { return; }
        const type = String(message.type ?? "");
        if (type === "connected") {
          send({
            type: "publisher-register",
            protocolVersion: 2,
            contestSessionId,
            resumeSessionId: sessionIdRef.current,
          });
        } else if (type === "publisher-registered") {
          if (registrationTimerRef.current) clearTimeout(registrationTimerRef.current);
          registrationTimerRef.current = null;
          sessionIdRef.current = String(message.sessionId);
          setSlot(Number(message.slot));
          setStatus("sharing");
          reconnectAttemptsRef.current = 0;
          send({ type: "publisher-ready" });
          if (heartbeatRef.current) clearInterval(heartbeatRef.current);
          heartbeatRef.current = setInterval(() => send({ type: "publisher-heartbeat" }), 10_000);
        } else if (type === "viewer-joined") {
          void createOfferForViewer(String(message.viewerConnectionId), String(message.negotiationId ?? ""), String(message.focusToken ?? ""), current);
        } else if (type === "viewer-left") {
          peersRef.current?.closeViewer(String(message.viewerConnectionId), typeof message.negotiationId === "string" ? message.negotiationId : undefined);
        } else if (type === "answer") {
          void peersRef.current?.answer(String(message.sourceConnectionId), String(message.negotiationId ?? ""), message.payload as RTCSessionDescriptionInit, current);
        } else if (type === "ice-candidate") {
          peersRef.current?.ice(String(message.sourceConnectionId), String(message.negotiationId ?? ""), message.payload as RTCIceCandidateInit, current);
        } else if (type === "signal-dropped") {
          // Stale viewer ICE/offer race — safe to ignore.
        } else if (type === "error") {
          if (shouldIgnorePublisherSignalingMessage(message)) return;
          const errorMessage = String(message.message || "Không thể chia sẻ màn hình.");
          toast.error(errorMessage);
          if (!sessionIdRef.current && !streamRef.current) {
            intentionallyStoppedRef.current = true;
            cleanup(true);
            setStatus("stopped");
          }
        }
      };
      socket.onclose = () => {
        if (!current()) return;
        if (registrationTimerRef.current) clearTimeout(registrationTimerRef.current);
        registrationTimerRef.current = null;
        socketRef.current = null;
        if (heartbeatRef.current) clearInterval(heartbeatRef.current);
        heartbeatRef.current = null;
        closePeers();
        if (intentionallyStoppedRef.current || !streamRef.current) return;
        const attempt = reconnectAttemptsRef.current + 1;
        reconnectAttemptsRef.current = attempt;
        setStatus("reconnecting");
        reconnectTimerRef.current = setTimeout(
          () => void connectRef.current(),
          Math.min(500 * 2 ** Math.min(attempt - 1, 8), 8_000),
        );
      };
      socket.onerror = () => { if (current()) socket.close(); };
    } catch (error) {
      if (!validGeneration()) return;
      setStatus("disconnected");
      toast.error(vietnameseShareError(error));
      cleanup(true);
    } finally {
      if (generation === connectionGenerationRef.current) connectingRef.current = false;
    }
  }, [cleanup, closePeers, contestSessionId, createOfferForViewer, send]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const stopSharing = useCallback(() => {
    intentionallyStoppedRef.current = true;
    send({ type: "publisher-stop" });
    void deleteLiveScreenThumbnail(contestSessionId);
    cleanup(true);
    sessionIdRef.current = null;
    setSlot(null);
    setStatus("stopped");
  }, [cleanup, contestSessionId, send]);

  const attachNativeStop = useCallback((stream: MediaStream) => {
    const track = stream.getVideoTracks()[0];
    if (track) track.onended = () => stopSharing();
  }, [stopSharing]);

  const rejectInvalidCapture = useCallback((reason: "invalid-surface" | "surface-unknown" | "no-video-track") => {
    if (reason === "invalid-surface") {
      toast.error(ENTIRE_SCREEN_REQUIRED_MESSAGE);
      return;
    }
    if (reason === "surface-unknown") {
      toast.error(DISPLAY_SURFACE_UNAVAILABLE_MESSAGE);
      return;
    }
    toast.error("Không nhận được hình ảnh màn hình.");
  }, []);

  const startSharing = useCallback(async () => {
    if (!canShare) {
      toast.error("Thí sinh hiện không trong thời gian được phép chia sẻ màn hình.");
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error("Trình duyệt này không hỗ trợ chia sẻ màn hình.");
      return;
    }
    try {
      setStatus("connecting");
      intentionallyStoppedRef.current = false;
      reconnectAttemptsRef.current = 0;
      const captured = await captureEntireScreenDisplayMedia();
      if (!captured.ok) {
        setStatus("idle");
        rejectInvalidCapture(captured.reason);
        return;
      }
      streamRef.current = captured.stream;
      if (duelMode) {
        const videoTrack = captured.stream.getVideoTracks()[0];
        if (videoTrack) videoTrack.contentHint = "detail"; // keep text/code sharp over motion
      }
      onStreamChangeRef.current?.(captured.stream);
      attachNativeStop(captured.stream);
      await connect();
    } catch (error) {
      setStatus("idle");
      toast.error(vietnameseShareError(error));
    }
  }, [attachNativeStop, canShare, connect, duelMode, rejectInvalidCapture]);

  const changeScreen = useCallback(async () => {
    try {
      const captured = await captureEntireScreenDisplayMedia();
      if (!captured.ok) {
        rejectInvalidCapture(captured.reason);
        return;
      }
      const nextTrack = captured.stream.getVideoTracks()[0];
      if (!nextTrack) {
        stopMediaStream(captured.stream);
        toast.error("Không nhận được hình ảnh màn hình.");
        return;
      }
      for (const peer of peersRef.current?.peers ?? []) {
        const sender = peer.getSenders().find((item) => item.track?.kind === "video");
        if (sender) await sender.replaceTrack(nextTrack);
      }
      stopMediaStream(streamRef.current);
      streamRef.current = captured.stream;
      onStreamChangeRef.current?.(captured.stream);
      attachNativeStop(captured.stream);
      toast.success("Đã thay đổi màn hình chia sẻ.");
    } catch (error) {
      toast.error(vietnameseShareError(error));
    }
  }, [attachNativeStop, rejectInvalidCapture]);

  useEffect(() => {
    if (status !== "sharing" || !streamRef.current) return;
    let cancelled = false;
    const upload = async () => {
      const stream = streamRef.current;
      if (!stream || cancelled) return;
      const blob = await captureLiveScreenThumbnailBlob(stream);
      if (!blob || cancelled) return;
      try {
        await uploadLiveScreenThumbnail(contestSessionId, blob);
      } catch {
        // Thumbnail upload is best-effort; sharing must continue.
      }
    };
    void upload();
    const id = setInterval(() => void upload(), LIVE_SCREEN_THUMBNAIL_UPLOAD_INTERVAL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [contestSessionId, status]);

  useEffect(() => () => {
    intentionallyStoppedRef.current = true;
    send({ type: "publisher-stop" });
    void deleteLiveScreenThumbnail(contestSessionId);
    cleanup(true);
  }, [cleanup, contestSessionId, send]);

  const active = ["connecting", "sharing", "disconnected", "reconnecting"].includes(status);
  return (
    <Card className="mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-semibold">Chia sẻ màn hình thi</h2>
            <Badge tone={status === "sharing" ? "green" : status === "disconnected" ? "red" : "slate"}>
              {LABELS[status]}{slot ? ` · Màn hình ${slot}` : ""}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Khi cửa sổ chia sẻ xuất hiện, hãy chọn <strong>Toàn bộ màn hình / Entire Screen</strong>. Không chọn tab
            hoặc cửa sổ riêng.{" "}
            {duelMode
              ? "Webcam được bật riêng ở khu vực “Kết nối trình chiếu Chung kết tổng” bên dưới."
              : "Camera và microphone không được bật."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!active ? (
            <Button type="button" onClick={() => void startSharing()} disabled={!canShare}>
              <MonitorUp className="h-4 w-4" /> Chia sẻ màn hình
            </Button>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={() => void changeScreen()} disabled={status !== "sharing"}>
                <RefreshCw className="h-4 w-4" /> Thay đổi màn hình
              </Button>
              <Button type="button" variant="destructive" onClick={stopSharing}>
                <Square className="h-4 w-4" /> Dừng chia sẻ
              </Button>
            </>
          )}
        </div>
      </div>
    </Card>
  );
}
