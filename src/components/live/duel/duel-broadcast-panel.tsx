"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, CheckCircle2, MonitorUp, Radio } from "lucide-react";
import { toast } from "sonner";
import { Badge, Card } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import {
  liveScreenWebSocketUrl,
  loadLiveScreenConfig,
  shouldIgnorePublisherSignalingMessage,
  type LiveScreenConfig,
} from "@/lib/live-screen-client";
import { LiveScreenPublisherPeers } from "@/lib/live-screen-negotiation";
import { canMarkDuelReady } from "@/server/domain/live-duel";
import type { ShareStatus } from "@/components/live/participant-screen-share";

type CameraStatus = "idle" | "requesting" | "connecting" | "live" | "reconnecting" | "stopped";

const CAMERA_LABELS: Record<CameraStatus, string> = {
  idle: "Webcam đang tắt",
  requesting: "Đang xin quyền camera…",
  connecting: "Đang kết nối",
  live: "Webcam đang phát",
  reconnecting: "Đang kết nối lại",
  stopped: "Webcam đã dừng",
};

const SCREEN_LABELS: Record<ShareStatus, string> = {
  idle: "Chưa chia sẻ",
  connecting: "Đang kết nối",
  sharing: "Đang chia sẻ",
  disconnected: "Mất kết nối",
  reconnecting: "Đang kết nối lại",
  stopped: "Đã dừng",
};

/** Camera upstream cap: low bitrate keeps the webcam from starving the screen share. */
const CAMERA_MAX_BITRATE = 600_000;
const CAMERA_MAX_FRAMERATE = 24;

function browserSupportMessage(): string | null {
  if (typeof navigator === "undefined") return null;
  if (!navigator.mediaDevices?.getUserMedia) return "Trình duyệt này không hỗ trợ truy cập webcam.";
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (mobile || !navigator.mediaDevices.getDisplayMedia) {
    return "Thiết bị/trình duyệt này không hỗ trợ ổn định việc chia sẻ màn hình cùng lúc với webcam. Vui lòng dùng Chrome hoặc Edge trên laptop/máy tính để dự Chung kết tổng.";
  }
  return null;
}

export function vietnameseCameraError(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") {
      return "Bạn đã từ chối hoặc trình duyệt đang chặn quyền camera. Hãy cho phép trong cài đặt trang web rồi thử lại.";
    }
    if (error.name === "NotFoundError" || error.name === "OverconstrainedError") {
      return "Không tìm thấy webcam phù hợp. Hãy cắm webcam hoặc chọn thiết bị khác.";
    }
    if (error.name === "NotReadableError" || error.name === "AbortError") {
      return "Webcam đang được ứng dụng khác sử dụng hoặc không đọc được. Hãy đóng ứng dụng đó rồi thử lại.";
    }
  }
  return error instanceof Error ? error.message : "Không bật được webcam.";
}

function PreviewVideo({ stream, label, muted = true }: { stream: MediaStream | null; label: string; muted?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => undefined);
  }, [stream]);
  return (
    <div className="relative aspect-video overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        className="absolute inset-0 h-full w-full object-contain"
        aria-label={label}
      />
      {!stream ? (
        <p className="absolute inset-0 flex items-center justify-center px-3 text-center text-xs text-slate-400">
          Chưa có hình · {label}
        </p>
      ) : null}
    </div>
  );
}

export function DuelBroadcastPanel({
  contestSessionId,
  teamName,
  sideLabel,
  isRehearsal,
  screenStatus,
  screenStream,
}: {
  contestSessionId: string;
  teamName: string | null;
  sideLabel: string | null;
  isRehearsal: boolean;
  screenStatus: ShareStatus;
  screenStream: MediaStream | null;
}) {
  const [status, setStatus] = useState<CameraStatus>("idle");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState("");
  const [ready, setReady] = useState(false);
  // This panel only mounts client-side (after the participant-state fetch), so reading `navigator` is safe.
  const [supportMessage] = useState<string | null>(browserSupportMessage);

  const streamRef = useRef<MediaStream | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const configRef = useRef<LiveScreenConfig | null>(null);
  const peersRef = useRef<LiveScreenPublisherPeers | null>(null);
  const generationRef = useRef(0);
  const connectingRef = useRef(false);
  const stoppedRef = useRef(true);
  const attemptsRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const registrationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const connectRef = useRef<() => Promise<void>>(async () => undefined);

  const refreshDevices = useCallback(async () => {
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      setDevices(list.filter((item) => item.kind === "videoinput"));
    } catch {
      /* device labels are best-effort */
    }
  }, []);

  const send = useCallback((message: Record<string, unknown>) => {
    if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify(message));
  }, []);

  const teardownSocket = useCallback(() => {
    generationRef.current += 1;
    connectingRef.current = false;
    for (const ref of [reconnectTimerRef, registrationTimerRef]) {
      if (ref.current) clearTimeout(ref.current);
      ref.current = null;
    }
    if (heartbeatRef.current) clearInterval(heartbeatRef.current);
    heartbeatRef.current = null;
    peersRef.current?.close();
    peersRef.current = null;
    const socket = socketRef.current;
    socketRef.current = null;
    if (socket) {
      socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
      if (socket.readyState <= WebSocket.OPEN) socket.close();
    }
  }, []);

  const releaseCamera = useCallback(() => {
    for (const track of streamRef.current?.getTracks() ?? []) {
      track.onended = null;
      track.stop();
    }
    streamRef.current = null;
    setCameraStream(null);
  }, []);

  const stopCamera = useCallback(
    (notify = true) => {
      stoppedRef.current = true;
      if (notify) send({ type: "publisher-stop" });
      teardownSocket();
      releaseCamera();
      setReady(false);
      setStatus("stopped");
    },
    [releaseCamera, send, teardownSocket],
  );

  const connect = useCallback(async () => {
    if (!streamRef.current || stoppedRef.current || connectingRef.current) return;
    if (socketRef.current && socketRef.current.readyState <= WebSocket.OPEN) return;
    connectingRef.current = true;
    const generation = ++generationRef.current;
    const valid = () => generation === generationRef.current && !stoppedRef.current && Boolean(streamRef.current);
    peersRef.current?.close();
    try {
      const config = configRef.current ?? (await loadLiveScreenConfig());
      if (!valid()) return;
      configRef.current = config;
      const socket = new WebSocket(liveScreenWebSocketUrl(config.websocketPath));
      socketRef.current = socket;
      const current = () => valid() && socketRef.current === socket;
      registrationTimerRef.current = setTimeout(() => {
        if (current()) socket.close();
      }, 8_000);
      socket.onmessage = (event) => {
        if (!current()) return;
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(String(event.data)) as Record<string, unknown>;
        } catch {
          return;
        }
        const type = String(message.type ?? "");
        if (type === "connected") {
          send({
            type: "publisher-register",
            protocolVersion: 2,
            sourceKind: "camera",
            contestSessionId,
            micEnabled: false,
          });
        } else if (type === "publisher-registered") {
          if (registrationTimerRef.current) clearTimeout(registrationTimerRef.current);
          registrationTimerRef.current = null;
          attemptsRef.current = 0;
          setStatus("live");
          send({ type: "publisher-ready" });
          send({ type: "publisher-meta", micEnabled: false });
          if (heartbeatRef.current) clearInterval(heartbeatRef.current);
          heartbeatRef.current = setInterval(() => send({ type: "publisher-heartbeat" }), 10_000);
        } else if (type === "viewer-joined") {
          const stream = streamRef.current;
          if (!stream) return;
          if (!peersRef.current) peersRef.current = new LiveScreenPublisherPeers(send, () => undefined);
          void peersRef.current.offer(
            String(message.viewerConnectionId),
            String(message.negotiationId ?? ""),
            String(message.focusToken ?? ""),
            stream,
            { iceServers: config.iceServers },
            current,
            { maxVideoBitrate: CAMERA_MAX_BITRATE, maxFramerate: CAMERA_MAX_FRAMERATE },
          );
        } else if (type === "viewer-left") {
          peersRef.current?.closeViewer(
            String(message.viewerConnectionId),
            typeof message.negotiationId === "string" ? message.negotiationId : undefined,
          );
        } else if (type === "answer") {
          void peersRef.current?.answer(
            String(message.sourceConnectionId),
            String(message.negotiationId ?? ""),
            message.payload as RTCSessionDescriptionInit,
            current,
          );
        } else if (type === "ice-candidate") {
          peersRef.current?.ice(
            String(message.sourceConnectionId),
            String(message.negotiationId ?? ""),
            message.payload as RTCIceCandidateInit,
            current,
          );
        } else if (type === "publisher-meta-ack") {
          setReady(message.ready === true);
        } else if (type === "error") {
          if (shouldIgnorePublisherSignalingMessage(message)) return;
          toast.error(String(message.message || "Không thể truyền webcam."));
          if (registrationTimerRef.current) {
            // Registration rejected (not enabled, wrong team, camera held elsewhere): do not retry-loop.
            stoppedRef.current = true;
            teardownSocket();
            releaseCamera();
            setStatus("stopped");
            setReady(false);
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
        peersRef.current?.close();
        peersRef.current = null;
        if (stoppedRef.current || !streamRef.current) return;
        const attempt = ++attemptsRef.current;
        setStatus("reconnecting");
        setReady(false);
        reconnectTimerRef.current = setTimeout(
          () => void connectRef.current(),
          Math.min(500 * 2 ** Math.min(attempt - 1, 8), 8_000),
        );
      };
      socket.onerror = () => {
        if (current()) socket.close();
      };
    } catch (error) {
      if (valid()) {
        toast.error(error instanceof Error ? error.message : "Không kết nối được tín hiệu.");
        stopCamera(false);
      }
    } finally {
      if (generation === generationRef.current) connectingRef.current = false;
    }
  }, [contestSessionId, releaseCamera, send, stopCamera, teardownSocket]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  const startCamera = useCallback(async () => {
    if (supportMessage) return;
    try {
      setStatus("requesting");
      stoppedRef.current = false;
      attemptsRef.current = 0;
      releaseCamera();
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 24, max: 30 },
        },
        audio: false,
      });
      const videoTrack = stream.getVideoTracks()[0];
      if (!videoTrack) throw new Error("Không nhận được hình ảnh từ webcam.");
      videoTrack.contentHint = "motion";
      // Camera or permission revoked mid-session → stop immediately so BTC sees the real state.
      videoTrack.onended = () => {
        toast.error("Webcam đã ngắt hoặc bị thu hồi quyền.");
        stopCamera(true);
      };
      streamRef.current = stream;
      setCameraStream(stream);
      setStatus("connecting");
      void refreshDevices();
      await connect();
    } catch (error) {
      stoppedRef.current = true;
      releaseCamera();
      setStatus("idle");
      toast.error(vietnameseCameraError(error));
    }
  }, [connect, deviceId, refreshDevices, releaseCamera, stopCamera, supportMessage]);

  const screenActive = screenStatus === "sharing";
  const cameraActive = status === "live";
  const canReady = canMarkDuelReady({ screenActive, cameraActive });

  useEffect(() => {
    // Screen share or webcam dropped after "Sẵn sàng": withdraw readiness immediately.
    // The server acks with ready=false, which updates the button state.
    if (ready && !canReady) send({ type: "publisher-meta", ready: false });
  }, [canReady, ready, send]);

  useEffect(() => {
    void (async () => {
      if (!navigator.mediaDevices?.enumerateDevices) return;
      await refreshDevices();
    })();
    return () => {
      stoppedRef.current = true;
      if (socketRef.current?.readyState === WebSocket.OPEN) {
        socketRef.current.send(JSON.stringify({ type: "publisher-stop" }));
      }
      teardownSocket();
      for (const track of streamRef.current?.getTracks() ?? []) {
        track.onended = null;
        track.stop();
      }
      streamRef.current = null;
    };
  }, [refreshDevices, teardownSocket]);

  const active = status === "requesting" || status === "connecting" || status === "live" || status === "reconnecting";

  return (
    <Card className="mt-6 border-2 border-[#4285f4]/40" data-testid="duel-broadcast-panel">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-semibold">Kết nối trình chiếu Chung kết tổng</h2>
            {isRehearsal ? <Badge tone="gold">REHEARSAL</Badge> : null}
            {sideLabel ? <Badge tone="slate">Đội {sideLabel}</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {teamName ? <strong>{teamName}</strong> : "Đội của bạn"} sẽ được hiển thị đối kháng trên màn hình sân khấu.
            Webcam và màn hình được gửi thành <strong>hai nguồn video riêng</strong> (không thu âm thanh); hình chỉ lên
            sân khấu khi Ban Tổ chức bấm “Đưa lên màn hình”. Không ghi hình mặc định.
          </p>
        </div>
        {cameraActive ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1 text-xs font-bold text-white" role="status">
            <Radio className="h-3.5 w-3.5 animate-pulse" aria-hidden /> ĐANG PHÁT WEBCAM TỚI BTC
          </span>
        ) : null}
      </div>

      {supportMessage ? (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="alert">
          {supportMessage}
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">Xem trước màn hình</p>
            <Badge tone={screenActive ? "green" : screenStatus === "disconnected" ? "red" : "slate"}>
              {SCREEN_LABELS[screenStatus]}
            </Badge>
          </div>
          <PreviewVideo stream={screenStream} label="màn hình đang chia sẻ" />
          <p className="mt-2 text-xs text-slate-500">
            <MonitorUp className="mr-1 inline h-3.5 w-3.5" aria-hidden />
            Bật/tắt chia sẻ màn hình ở khung “Chia sẻ màn hình thi” phía trên.
          </p>
        </div>
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium">Xem trước webcam</p>
            <Badge tone={cameraActive ? "green" : status === "reconnecting" ? "gold" : "slate"} data-testid="duel-camera-status">
              {CAMERA_LABELS[status]}
            </Badge>
          </div>
          <PreviewVideo stream={cameraStream} label="webcam" />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="mb-1 block text-xs text-slate-500">Thiết bị webcam</span>
          <select
            className="rounded-lg border bg-white px-3 py-2 text-sm"
            value={deviceId}
            onChange={(event) => setDeviceId(event.target.value)}
            disabled={active}
            aria-label="Chọn webcam"
          >
            <option value="">Mặc định</option>
            {devices.map((device, index) => (
              <option key={device.deviceId || index} value={device.deviceId}>
                {device.label || `Webcam ${index + 1}`}
              </option>
            ))}
          </select>
        </label>
        {!active ? (
          <Button type="button" onClick={() => void startCamera()} disabled={Boolean(supportMessage)} data-testid="duel-start-camera">
            <Camera className="h-4 w-4" /> Bật webcam
          </Button>
        ) : (
          <Button type="button" variant="destructive" onClick={() => stopCamera(true)} data-testid="duel-stop-camera">
            <CameraOff className="h-4 w-4" /> Tắt webcam
          </Button>
        )}
        <Button
          type="button"
          variant={ready && canReady ? "accent" : "default"}
          disabled={!canReady}
          onClick={() => send({ type: "publisher-meta", ready: !(ready && canReady) })}
          data-testid="duel-ready"
          title={canReady ? undefined : "Cần chia sẻ màn hình và bật webcam trước"}
        >
          <CheckCircle2 className="h-4 w-4" /> {ready && canReady ? "Đã sẵn sàng (bấm để hủy)" : "Sẵn sàng"}
        </Button>
      </div>
      {!canReady ? (
        <p className="mt-2 text-xs text-slate-500">
          Nút “Sẵn sàng” chỉ sáng khi cả màn hình và webcam đang hoạt động. Nếu webcam lỗi giữa trận, BTC sẽ được cảnh báo —
          đồng hồ và trạng thái thi đấu không bị ảnh hưởng.
        </p>
      ) : null}
    </Card>
  );
}
