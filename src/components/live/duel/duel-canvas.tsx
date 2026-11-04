"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { LiveScreenVideo } from "@/components/live/live-screen-video";
import { EMPTY_DUEL_SOURCE, useDuelSnapshot, type DuelViewers } from "@/components/live/duel/use-duel-sources";
import type { LiveDuelSourceViewer } from "@/lib/live-duel-source-viewer";
import {
  DUEL_CANVAS,
  DUEL_CANVAS_HEADER_HEIGHT,
  DUEL_FRAME_HEADER_HEIGHT,
  duelCameraBox,
  duelLayoutBoxes,
  duelScreenArea,
  duelSignalLabel,
  duelVsPlacement,
  type DuelBox,
  type DuelScene,
  type DuelSide,
  type DuelSignalLabel,
} from "@/server/domain/live-duel";
import {
  DUEL_HEADER_SLOTS,
  DUEL_LOGO_SIZES,
  DUEL_LOGO_SRC,
  DUEL_PARTNER_LOGO_SRC,
  DUEL_THEME,
  duelFrameHeaderBg,
  type DuelPartnerLogoVariant,
} from "@/components/live/duel/duel-theme";
import { useDuelMatchTimers } from "@/components/live/duel/use-duel-match-timers";
import { finalsTimerKindLabel, selectDisplayTimer } from "@/lib/duel-timer-display";
import { formatTimerClock } from "@/server/domain/match-setup";

export type DuelCanvasTeam = { displayName: string; institution: string | null };

export const SIGNAL_TEXT: Record<DuelSignalLabel, string> = {
  live: "Trực tiếp",
  connecting: "Đang kết nối",
  reconnecting: "Đang kết nối lại",
  lost: "Mất tín hiệu",
  none: "Chưa có tín hiệu",
};

export const SIGNAL_COLOR: Record<DuelSignalLabel, string> = {
  live: "#34a853",
  connecting: "#fbbc04",
  reconnecting: "#fbbc04",
  lost: "#ea4335",
  none: "#94a3b8",
};

/** Scales the fixed 1920×1080 design canvas to whatever 16:9 box the parent gives it. */
export function ScaledCanvas({ children, className = "" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setScale(element.clientWidth / DUEL_CANVAS.width);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={ref} className={`relative w-full overflow-hidden ${className}`} style={{ aspectRatio: "16 / 9" }}>
      <div
        className="absolute left-0 top-0 origin-top-left"
        style={{ width: DUEL_CANVAS.width, height: DUEL_CANVAS.height, transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  );
}

function SignalChip({ label }: { label: DuelSignalLabel }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 px-3 py-1 text-[22px] font-semibold text-slate-800 shadow-sm"
      data-signal={label}
    >
      <span className="h-3.5 w-3.5 rounded-full" style={{ background: SIGNAL_COLOR[label] }} />
      {SIGNAL_TEXT[label]}
    </span>
  );
}

export function SourceVideo({ viewer, className }: { viewer: LiveDuelSourceViewer | null; className: string }) {
  const snapshot = useDuelSnapshot(viewer);
  const onFirstFrame = useCallback((stream: MediaStream) => viewer?.markMediaReady(stream), [viewer]);
  const live = snapshot.status === "active" && snapshot.mediaReady;
  return (
    <LiveScreenVideo
      stream={snapshot.status === "active" ? snapshot.stream : null}
      ready={live}
      onFirstFrame={onFirstFrame}
      className={className}
    />
  );
}

export function sourceSignal(snapshot: typeof EMPTY_DUEL_SOURCE): DuelSignalLabel {
  if (snapshot.wsState !== "connected") return snapshot.wsState === "connecting" ? "connecting" : "lost";
  return duelSignalLabel({ status: snapshot.status, mediaReady: snapshot.mediaReady });
}

function DuelModeBadge({ isRehearsal, size = "stage" }: { isRehearsal: boolean; size?: "stage" | "compact" }) {
  const label = isRehearsal ? "REHEARSAL" : "OFFICIAL";
  const compact = size === "compact";
  const rehearsal =
    "border-amber-500/90 bg-amber-50/95 text-amber-950";
  const official =
    "border-[#0b1f3a]/25 bg-white/95 text-[#0b1f3a]";
  const tone = isRehearsal ? rehearsal : official;
  return (
    <span
      className={`rounded-lg border-2 font-black shadow-sm ${tone} ${
        compact ? "px-3 py-0.5 text-[18px] tracking-[0.22em]" : "px-5 py-1 text-[22px] tracking-[0.28em]"
      }`}
      data-testid="duel-mode-badge"
      data-mode={isRehearsal ? "rehearsal" : "official"}
    >
      {label}
    </span>
  );
}

function DuelBrandStack({
  isRehearsal,
  variant,
  logoTestId = "duel-logo",
}: {
  isRehearsal: boolean;
  variant: "header" | "headerCompact" | "standby";
  logoTestId?: string;
}) {
  const sizes = variant === "standby" ? DUEL_LOGO_SIZES.standby : variant === "headerCompact" ? DUEL_LOGO_SIZES.headerCompact : DUEL_LOGO_SIZES.header;
  const badgeSize = variant === "headerCompact" ? "compact" : "stage";
  return (
    <>
      <DuelModeBadge isRehearsal={isRehearsal} size={badgeSize} />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={DUEL_LOGO_SRC}
        alt="AI Arena Viet Nam 2026 — Final Round"
        className="mt-2 object-contain object-center"
        style={{ height: sizes.height, width: "auto", maxWidth: sizes.maxWidth }}
        data-testid={logoTestId}
      />
    </>
  );
}

function DuelHeaderTimer({ timer }: { timer: ReturnType<typeof selectDisplayTimer> }) {
  if (!timer) {
    return (
      <div
        className="rounded-xl border border-slate-200/80 bg-white/90 px-5 py-3 shadow-sm"
        data-testid="duel-header-timer"
        data-state="idle"
      >
        <p className="text-[20px] font-semibold uppercase tracking-wide text-slate-500">Thời gian</p>
        <p className="font-mono text-[44px] font-bold tabular-nums leading-none text-slate-400">—:—</p>
      </div>
    );
  }
  const paused = timer.status === "PAUSED";
  const done = timer.status === "COMPLETED" || timer.remainingSeconds <= 0;
  const clock = done ? "00:00" : formatTimerClock(timer.remainingSeconds);
  return (
    <div
      className="rounded-xl border border-slate-200/80 bg-white/95 px-5 py-3 shadow-md"
      data-testid="duel-header-timer"
      data-state={timer.status ?? "unknown"}
      data-kind={timer.kind}
    >
      <p className="text-[20px] font-bold uppercase tracking-wide text-[#0b1f3a]">
        {finalsTimerKindLabel(timer.kind)}
        {paused ? (
          <span className="ml-2 rounded-md bg-amber-100 px-2 py-0.5 text-[16px] font-black text-amber-900">TẠM DỪNG</span>
        ) : null}
      </p>
      <p className="font-mono text-[52px] font-black tabular-nums leading-none text-[#0b1f3a]">{clock}</p>
    </div>
  );
}

function DuelPartnerLogoHeader({ variant }: { variant: DuelPartnerLogoVariant }) {
  const maxW = variant === "headerCompact" ? 380 : DUEL_HEADER_SLOTS.partnerMaxWidth;
  const maxH = variant === "headerCompact" ? 120 : DUEL_HEADER_SLOTS.partnerMaxHeight;
  return (
    <div className="flex max-h-full items-center justify-end" data-testid="duel-partner-logo">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={DUEL_PARTNER_LOGO_SRC}
        alt="Đơn vị tổ chức VNU, Google và đơn vị đăng cai UET"
        className="block object-contain object-right"
        style={{ maxWidth: maxW, maxHeight: maxH, width: "auto", height: "auto" }}
        draggable={false}
      />
    </div>
  );
}

function DuelCanvasHeader({
  isRehearsal,
  layout,
  timer,
  showCenterBrand,
}: {
  isRehearsal: boolean;
  layout: DuelScene["layout"];
  timer: ReturnType<typeof selectDisplayTimer>;
  showCenterBrand: boolean;
}) {
  const compact = layout === "FULLSCREEN_A" || layout === "FULLSCREEN_B";
  const partnerVariant: DuelPartnerLogoVariant =
    layout === "STANDBY" ? "standbyCanvas" : compact ? "headerCompact" : "header";
  return (
    <header
      className="absolute left-0 right-0 z-[6] grid items-center gap-6 px-10"
      style={{
        top: 8,
        height: DUEL_CANVAS_HEADER_HEIGHT - 8,
        gridTemplateColumns: "minmax(280px, 1fr) auto minmax(280px, 1fr)",
      }}
      data-testid="duel-canvas-header"
    >
      <div className="justify-self-start self-center">
        <DuelHeaderTimer timer={timer} />
      </div>
      <div className="justify-self-center self-center">
        {showCenterBrand ? (
          <DuelBrandStack
            isRehearsal={isRehearsal}
            variant={compact ? "headerCompact" : "header"}
            logoTestId="duel-logo"
          />
        ) : null}
      </div>
      <div className="justify-self-end self-center">
        <DuelPartnerLogoHeader variant={partnerVariant} />
      </div>
    </header>
  );
}

function DuelFrame({
  side,
  box,
  scene,
  team,
  viewers,
  variant,
}: {
  side: DuelSide;
  box: DuelBox;
  scene: DuelScene;
  team: DuelCanvasTeam | undefined;
  viewers: DuelViewers | null;
  variant: "stage" | "monitor";
}) {
  const screenViewer = viewers?.[side].screen ?? null;
  const cameraViewer = viewers?.[side].camera ?? null;
  const screen = useDuelSnapshot(screenViewer);
  const camera = useDuelSnapshot(cameraViewer);
  const screenSignal = sourceSignal(screen);
  const cameraSignal = sourceSignal(camera);
  const area = duelScreenArea(box);
  const cameraConfig = side === "A" ? scene.cameraA : scene.cameraB;
  const cameraRect = duelCameraBox({ w: area.w, h: area.h }, cameraConfig);
  const accent = side === "A" ? DUEL_THEME.accentA : DUEL_THEME.accentB;
  const compact = box.w < 700;

  return (
    <div
      className="absolute z-[1] overflow-hidden rounded-[28px] border-[3px] bg-white"
      style={{
        boxShadow: DUEL_THEME.frameShadow,
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
        borderColor: accent,
      }}
      data-testid={`duel-frame-${side}`}
      data-screen-signal={screenSignal}
      data-camera-signal={cameraSignal}
    >
      <div
        className="flex items-center justify-between gap-4 px-8"
        style={{ height: DUEL_FRAME_HEADER_HEIGHT, background: duelFrameHeaderBg(accent) }}
      >
        <div className="flex min-w-0 items-baseline gap-4">
          <span className="rounded-lg px-3 py-0.5 text-[30px] font-black text-white" style={{ background: accent }}>
            {side}
          </span>
          <span className="truncate text-[38px] font-extrabold leading-none text-slate-900" data-testid={`duel-team-${side}`}>
            {team?.displayName ?? `Đội ${side}`}
          </span>
          {!compact && team?.institution ? (
            <span className="truncate text-[24px] font-medium text-slate-600">{team.institution}</span>
          ) : null}
        </div>
        {variant === "monitor" ? <SignalChip label={screenSignal} /> : null}
      </div>

      <div className="absolute left-0 right-0" style={{ top: DUEL_FRAME_HEADER_HEIGHT, height: area.h, background: DUEL_THEME.screenBg }}>
        <SourceVideo
          viewer={screenViewer}
          className="absolute inset-0 h-full w-full object-contain transition-opacity duration-150"
        />
        {screenSignal !== "live" ? (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center"
            style={{ background: DUEL_THEME.nosignalBg, color: DUEL_THEME.nosignalText }}
            data-testid={`duel-screen-nosignal-${side}`}
          >
            <span className="text-[44px] font-bold">{SIGNAL_TEXT[screenSignal]}</span>
            <span className="text-[26px] text-slate-500">Màn hình đội {team?.displayName ?? side}</span>
          </div>
        ) : null}

        {cameraConfig.visible ? (
          <div
            className="absolute overflow-hidden rounded-2xl border-[3px] shadow-lg"
            style={{
              borderColor: DUEL_THEME.cameraBorder,
              background: DUEL_THEME.cameraFallback,
              left: cameraRect.x,
              top: cameraRect.y,
              width: cameraRect.w,
              height: cameraRect.h,
            }}
            data-testid={`duel-camera-${side}`}
            data-signal={cameraSignal}
          >
            <SourceVideo viewer={cameraViewer} className="absolute inset-0 h-full w-full object-cover" />
            {cameraSignal !== "live" ? (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-200/90 text-center text-[22px] font-semibold text-slate-700">
                {cameraSignal === "reconnecting" || cameraSignal === "connecting" ? "Webcam đang kết nối" : "Webcam chưa sẵn sàng"}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function DuelCanvas({
  scene,
  teams,
  viewers,
  isRehearsal,
  variant,
  className = "",
  testId = "duel-canvas",
  matchId,
  matchStatus,
}: {
  scene: DuelScene;
  teams: Partial<Record<DuelSide, DuelCanvasTeam>>;
  viewers: DuelViewers | null;
  isRehearsal: boolean;
  variant: "stage" | "monitor";
  className?: string;
  testId?: string;
  /** CK session id — drives official Admin timers in the header. */
  matchId?: string | null;
  matchStatus?: string;
}) {
  const matchTimers = useDuelMatchTimers(matchId);
  const displayTimer = selectDisplayTimer(matchTimers, matchStatus);
  const boxes = duelLayoutBoxes(scene.layout);
  const vsPlacement = duelVsPlacement(boxes);
  const standby = scene.layout === "STANDBY";
  const showCenterBrand = !standby;
  return (
    <ScaledCanvas className={className}>
      <div
        className={`absolute inset-0 text-slate-900 ${DUEL_THEME.canvasClass}`}
        data-testid={testId}
        data-layout={scene.layout}
        data-rehearsal={isRehearsal ? "true" : "false"}
      >
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
          <div className="absolute -left-24 -top-24 h-[420px] w-[420px] rounded-full bg-[#4285f4]/12 blur-3xl" />
          <div className="absolute right-0 top-24 h-[360px] w-[360px] rounded-full bg-[#db4437]/10 blur-3xl" />
          <div className="absolute bottom-0 left-1/4 h-[380px] w-[380px] rounded-full bg-[#f4b400]/12 blur-3xl" />
          <div className="absolute bottom-8 right-16 h-[400px] w-[400px] rounded-full bg-[#0f9d58]/10 blur-3xl" />
        </div>
        <div
          className="absolute inset-x-0 top-0 z-[1] h-2"
          style={{ background: DUEL_THEME.rainbow }}
        />
        <DuelCanvasHeader
          isRehearsal={isRehearsal}
          layout={scene.layout}
          timer={displayTimer}
          showCenterBrand={showCenterBrand}
        />

        {standby ? (
          <div
            className="absolute inset-x-0 flex flex-col items-center justify-center gap-6"
            style={{ top: DUEL_CANVAS_HEADER_HEIGHT, bottom: 0 }}
            data-testid="duel-standby"
          >
            <DuelBrandStack isRehearsal={isRehearsal} variant="standby" logoTestId="duel-logo-standby" />
            <p className="text-[38px] font-medium" style={{ color: DUEL_THEME.standbySub }}>
              Vui lòng chờ trong giây lát…
            </p>
          </div>
        ) : (
          <>
            {boxes.A ? (
              <DuelFrame side="A" box={boxes.A} scene={scene} team={teams.A} viewers={viewers} variant={variant} />
            ) : null}
            {boxes.B ? (
              <DuelFrame side="B" box={boxes.B} scene={scene} team={teams.B} viewers={viewers} variant={variant} />
            ) : null}
            {vsPlacement ? (
              <div
                className="absolute z-[3] -translate-x-1/2 -translate-y-1/2 select-none text-center"
                style={{ left: vsPlacement.x, top: vsPlacement.y, maxWidth: vsPlacement.maxFontPx * 1.4 }}
                data-testid="duel-vs"
              >
                <span
                  className="font-black leading-none tracking-tight drop-shadow-[0_2px_12px_rgba(15,23,42,0.12)]"
                  style={{
                    fontSize: vsPlacement.maxFontPx,
                    background: DUEL_THEME.vsGradient,
                    WebkitBackgroundClip: "text",
                    backgroundClip: "text",
                    color: "transparent",
                  }}
                >
                  VS
                </span>
              </div>
            ) : null}
          </>
        )}
      </div>
    </ScaledCanvas>
  );
}
