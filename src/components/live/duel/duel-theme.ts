/** Shared Live Duel stage styling — aligned with landing `.landing-grid` / pastel brand. */

export const DUEL_LOGO_SRC = "/live-duel/logo_duel.png";
export const DUEL_PARTNER_LOGO_SRC = "/live-duel/vnu-gg-logo.png";
/** Source PNG 2172×724 — VNU+Google organizers + UET host lockup. */
export const DUEL_PARTNER_LOGO_ASPECT = 2172 / 724;

export const DUEL_HEADER_SLOTS = {
  /** Max width for partner lockup in the header (design px at 1920). */
  partnerMaxWidth: 460,
  partnerMaxHeight: 152,
  timerMinWidth: 300,
} as const;

export type DuelPartnerLogoVariant = "header" | "headerCompact" | "standbyCanvas";

/** @deprecated Partner logo is laid out in the header grid; returns sizing hints only. */
export function duelPartnerLogoLayout(variant: DuelPartnerLogoVariant): { width: number; centerY: number } {
  const width =
    variant === "headerCompact" ? 380 : variant === "standbyCanvas" ? 420 : DUEL_HEADER_SLOTS.partnerMaxWidth;
  return { width, centerY: DUEL_CANVAS_HEADER_CENTER_Y };
}

/** Vertical center of header content band (below rainbow bar). */
export const DUEL_CANVAS_HEADER_CENTER_Y = 108;

export const DUEL_THEME = {
  canvasClass: "landing-grid",
  title: "#0f172a",
  subtitle: "#b45309",
  vsBg: "#ffffff",
  vsBorder: "#4285f4",
  vsText: "#0f172a",
  standbyTitle: "#0f172a",
  standbySub: "#64748b",
  frameShadow: "0 24px 60px rgba(66, 133, 244, 0.12), 0 8px 24px rgba(15, 23, 42, 0.08)",
  screenBg: "#f1f5f9",
  nosignalBg: "rgba(255, 253, 251, 0.92)",
  nosignalText: "#0f172a",
  cameraBorder: "#ffffff",
  cameraFallback: "#e2e8f0",
  accentA: "#4285f4",
  accentB: "#db4437",
  rainbow: "linear-gradient(90deg,#4285f4,#db4437,#f4b400,#0f9d58)",
  vsGradient: "linear-gradient(135deg,#4285f4 0%,#db4437 45%,#f4b400 100%)",
} as const;

export const DUEL_LOGO_SIZES = {
  header: { height: 118, maxWidth: 720, top: 0 },
  headerCompact: { height: 72, maxWidth: 520, top: 0 },
  standby: { height: 220, maxWidth: 1280 },
} as const;

export function duelFrameHeaderBg(accent: string): string {
  return `linear-gradient(90deg, ${accent}22 0%, #ffffff 55%, #fffdfb 100%)`;
}
