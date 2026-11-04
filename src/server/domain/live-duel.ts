import { z } from "zod";
import type { Role } from "@/server/domain/permissions";

/**
 * Live Duel (CK-V3 / Top 2) domain rules — pure functions, no I/O.
 *
 * The duel feature is gated by (1) the real round (format + code + qualification count + exactly
 * two ACTIVE participants), (2) an explicit per-match enable flag set by BTC, and (3) role checks
 * enforced on the server. It never reads or writes scores, timers, phases or publication state.
 */

export const DUEL_ROUND_CODE = "CK-V3";
export const DUEL_SIDES = ["A", "B"] as const;
export type DuelSide = (typeof DUEL_SIDES)[number];
export type DuelSourceKind = "screen" | "camera";

export const DUEL_LAYOUTS = ["DUEL", "FOCUS_A", "FOCUS_B", "FULLSCREEN_A", "FULLSCREEN_B", "STANDBY"] as const;
export type DuelLayout = (typeof DUEL_LAYOUTS)[number];

export const DUEL_CORNERS = ["TOP_LEFT", "TOP_RIGHT", "BOTTOM_LEFT", "BOTTOM_RIGHT"] as const;
export type DuelCorner = (typeof DUEL_CORNERS)[number];

export const DUEL_CAMERA_SIZES = ["S", "M", "L"] as const;
export type DuelCameraSize = (typeof DUEL_CAMERA_SIZES)[number];

/** Webcam overlay width as a percentage of the team's screen area. Capped so it never hides much content. */
export const DUEL_CAMERA_WIDTH_PERCENT: Record<DuelCameraSize, number> = { S: 16, M: 22, L: 28 };
export const DUEL_MAX_CAMERA_AREA_RATIO = 0.09;

export type DuelCameraConfig = { visible: boolean; corner: DuelCorner; size: DuelCameraSize };
export type DuelScene = { layout: DuelLayout; cameraA: DuelCameraConfig; cameraB: DuelCameraConfig };

export const DEFAULT_DUEL_SCENE: DuelScene = {
  layout: "DUEL",
  cameraA: { visible: true, corner: "BOTTOM_RIGHT", size: "M" },
  cameraB: { visible: true, corner: "BOTTOM_RIGHT", size: "M" },
};

export const STANDBY_DUEL_SCENE: DuelScene = { ...DEFAULT_DUEL_SCENE, layout: "STANDBY" };

const cameraSchema = z.object({
  visible: z.boolean(),
  corner: z.enum(DUEL_CORNERS),
  size: z.enum(DUEL_CAMERA_SIZES),
});

export const duelSceneSchema = z.object({
  layout: z.enum(DUEL_LAYOUTS),
  cameraA: cameraSchema,
  cameraB: cameraSchema,
});

export function parseDuelScene(value: unknown, fallback: DuelScene = DEFAULT_DUEL_SCENE): DuelScene {
  const parsed = duelSceneSchema.safeParse(value);
  return parsed.success ? parsed.data : fallback;
}

export function sameDuelScene(a: DuelScene, b: DuelScene): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export type DuelEligibilityInput = {
  format: string;
  code: string;
  qualificationCount: number | null | undefined;
  activeParticipantCount: number;
};

/**
 * Top 2 is identified by the real round (CK-V3, qualificationCount 1, GROUP_RANKING) AND exactly two
 * active participants. Team count alone never enables the feature.
 */
export function isDuelEligibleRound(input: DuelEligibilityInput): boolean {
  return (
    input.format === "GROUP_RANKING" &&
    input.code === DUEL_ROUND_CODE &&
    input.qualificationCount === 1 &&
    input.activeParticipantCount === 2
  );
}

const CONTROL_ROLES: readonly Role[] = ["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"];

/** Preview/Program operators (existing `operations:control` population). */
export function canControlDuelProgram(roles: readonly Role[]): boolean {
  return roles.some((role) => CONTROL_ROLES.includes(role));
}

/**
 * Enabling duel for a match. Rehearsal: any operator. Production: ADMIN / SUPER_ADMIN only, because it
 * is the explicit BTC decision to put the feature in front of real teams.
 */
export function canEnableDuel(roles: readonly Role[], isRehearsal: boolean): boolean {
  if (isRehearsal) return canControlDuelProgram(roles);
  return roles.includes("SUPER_ADMIN") || roles.includes("ADMIN");
}

export type DuelBox = { x: number; y: number; w: number; h: number };
export type DuelLayoutBoxes = { A: DuelBox | null; B: DuelBox | null; showVs: boolean };

/** Design canvas — the renderer scales this 1920×1080 stage to any 16:9 viewport. */
export const DUEL_CANVAS = { width: 1920, height: 1080 } as const;
export const DUEL_FRAME_HEADER_HEIGHT = 72;

/**
 * Reserved header strip (timer · AI Arena · partner logos). Team frames always begin below this band.
 * Sync with `DuelCanvasHeader` in `duel-canvas.tsx`.
 */
export const DUEL_CANVAS_HEADER_HEIGHT = 200;
export const DUEL_VIDEO_REGION_GAP = 20;
export const DUEL_VIDEO_BOTTOM_MARGIN = 64;

/** @deprecated Legacy layout helper — video region no longer depends on brand stack height. */
export const DUEL_HEADER_BAND_HEIGHT = DUEL_CANVAS_HEADER_HEIGHT;

/** @deprecated Use `DUEL_CANVAS_HEADER_HEIGHT + DUEL_VIDEO_REGION_GAP` instead. */
export const DUEL_FOCUS_BRAND_FRAME_GAP = DUEL_VIDEO_REGION_GAP;

/** @deprecated Header is a fixed band; kept for older tests/docs references. */
export function duelBrandStackTop(_layout: DuelLayout): number {
  return 34;
}

/** @deprecated Header is a fixed band; bottom is always `DUEL_CANVAS_HEADER_HEIGHT`. */
export function duelBrandStackBottom(_layout: DuelLayout): number {
  return DUEL_CANVAS_HEADER_HEIGHT;
}

function duelContentRegion(_layout: DuelLayout): { x: number; y: number; w: number; h: number } {
  const x = 40;
  const w = 1840;
  const y = DUEL_CANVAS_HEADER_HEIGHT + DUEL_VIDEO_REGION_GAP;
  const h = DUEL_CANVAS.height - y - DUEL_VIDEO_BOTTOM_MARGIN;
  return { x, y, w, h };
}

/** Horizontal gap between A/B frames in DUEL layout — must fit the VS label. */
export const DUEL_SIDE_BY_SIDE_GAP = 112;

function frameIn(content: { x: number; y: number; w: number; h: number }, x: number, w: number, screenAspect = 16 / 9): DuelBox {
  const h = Math.min(content.h, Math.round(DUEL_FRAME_HEADER_HEIGHT + w / screenAspect));
  return { x, y: content.y + Math.round((content.h - h) / 2), w, h };
}

/** Frame boxes (team header + screen area) for each layout. Hidden frames are `null`. */
export function duelLayoutBoxes(layout: DuelLayout): DuelLayoutBoxes {
  const content = duelContentRegion(layout);
  switch (layout) {
    case "DUEL": {
      const w = Math.floor((content.w - DUEL_SIDE_BY_SIDE_GAP) / 2);
      return {
        A: frameIn(content, content.x, w),
        B: frameIn(content, content.x + w + DUEL_SIDE_BY_SIDE_GAP, w),
        showVs: true,
      };
    }
    case "FOCUS_A":
      return {
        A: frameIn(content, content.x, 1350),
        B: frameIn(content, content.x + 1350 + 40, 450),
        showVs: false,
      };
    case "FOCUS_B":
      return {
        A: frameIn(content, content.x, 450),
        B: frameIn(content, content.x + 450 + 40, 1350),
        showVs: false,
      };
    case "FULLSCREEN_A":
      return { A: { x: content.x, y: content.y, w: content.w, h: content.h }, B: null, showVs: false };
    case "FULLSCREEN_B":
      return { A: null, B: { x: content.x, y: content.y, w: content.w, h: content.h }, showVs: false };
    case "STANDBY":
      return { A: null, B: null, showVs: false };
  }
}

/** Screen area inside a frame (below the header). */
export function duelScreenArea(box: DuelBox): DuelBox {
  return { x: box.x, y: box.y + DUEL_FRAME_HEADER_HEIGHT, w: box.w, h: box.h - DUEL_FRAME_HEADER_HEIGHT };
}

const CAMERA_MARGIN = 14;

/**
 * Webcam rectangle in screen-area coordinates: a 16:9 box anchored to a corner of the (16:9, letterboxed)
 * shared-screen image, sized as a percentage of that image's width.
 */
export function duelCameraBox(screen: { w: number; h: number }, config: DuelCameraConfig): DuelBox {
  const contentW = Math.min(screen.w, (screen.h * 16) / 9);
  const contentH = (contentW * 9) / 16;
  const originX = (screen.w - contentW) / 2;
  const originY = (screen.h - contentH) / 2;
  const w = Math.round((contentW * DUEL_CAMERA_WIDTH_PERCENT[config.size]) / 100);
  const h = Math.round((w * 9) / 16);
  const x = Math.round(config.corner.endsWith("LEFT") ? originX + CAMERA_MARGIN : originX + contentW - w - CAMERA_MARGIN);
  const y = Math.round(config.corner.startsWith("TOP") ? originY + CAMERA_MARGIN : originY + contentH - h - CAMERA_MARGIN);
  return { x, y, w, h };
}

export function duelCameraAreaRatio(screen: { w: number; h: number }, config: DuelCameraConfig): number {
  const box = duelCameraBox(screen, config);
  return (box.w * box.h) / (screen.w * screen.h);
}

/** Center of the gutter between DUEL frames; `maxFontPx` caps VS size to the gap width. */
export function duelVsPlacement(boxes: DuelLayoutBoxes): { x: number; y: number; maxFontPx: number } | null {
  if (!boxes.showVs || !boxes.A || !boxes.B) return null;
  const gapLeft = boxes.A.x + boxes.A.w;
  const gapRight = boxes.B.x;
  const gapWidth = gapRight - gapLeft;
  if (gapWidth < 24) return null;
  const x = gapLeft + gapWidth / 2;
  const y = (boxes.A.y + boxes.A.h / 2 + boxes.B.y + boxes.B.h / 2) / 2;
  const maxFontPx = Math.min(76, Math.floor(gapWidth * 0.72));
  return { x, y, maxFontPx };
}

export function layoutShowsSide(layout: DuelLayout, side: DuelSide): boolean {
  const boxes = duelLayoutBoxes(layout);
  return Boolean(side === "A" ? boxes.A : boxes.B);
}

export function duelSourceKey(registrationId: string, kind: DuelSourceKind): string {
  return `${kind}:${registrationId}`;
}

export type DuelSourceStatus = "idle" | "connecting" | "active" | "reconnecting" | "stopped" | "disconnected";

export type DuelSignalLabel = "live" | "connecting" | "reconnecting" | "lost" | "none";

/** Operator/stage signal label — a stale/closed source is never shown as live. */
export function duelSignalLabel(params: { status: DuelSourceStatus; mediaReady: boolean }): DuelSignalLabel {
  if (params.status === "active") return params.mediaReady ? "live" : "connecting";
  if (params.status === "connecting") return "connecting";
  if (params.status === "reconnecting") return "reconnecting";
  if (params.status === "disconnected") return "lost";
  if (params.status === "stopped") return "none";
  return "none";
}

export type DuelPublisherCandidate = { participantId: string; slot: number; status: string };

/** Sticky publisher choice so two team members sharing never make the stage flap between streams. */
export function pickDuelPublisher(
  candidates: readonly DuelPublisherCandidate[],
  currentParticipantId: string | null,
): string | null {
  const live = candidates.filter((item) => ["active", "connecting", "reconnecting"].includes(item.status));
  if (live.length === 0) return null;
  const current = live.find((item) => item.participantId === currentParticipantId);
  if (current && current.status !== "reconnecting") return current.participantId;
  const sorted = [...live].sort((a, b) => {
    const rank = (item: DuelPublisherCandidate) => (item.status === "active" ? 0 : item.status === "connecting" ? 1 : 2);
    return rank(a) - rank(b) || a.slot - b.slot;
  });
  const best = sorted[0];
  if (current && best.status === "reconnecting") return current.participantId;
  return best.participantId;
}

/** Readiness: both a live screen share and a live webcam are required before a team can mark ready. */
export function canMarkDuelReady(params: { screenActive: boolean; cameraActive: boolean }): boolean {
  return params.screenActive && params.cameraActive;
}

export function effectiveDuelReady(params: { ready: boolean; screenActive: boolean; cameraActive: boolean }): boolean {
  return params.ready && canMarkDuelReady(params);
}

/** Candidate-side camera identity: one camera per team (registration) per contest session. */
export function duelCameraSessionKey(contestSessionId: string, registrationId: string): string {
  return `camera:${contestSessionId}:${registrationId}`;
}
