import Link from "next/link";
import { canManageGroupRankingBracket } from "@/server/domain/finals-control-room-access";
import type { Role } from "@/server/domain/permissions";
import { hasPermission } from "@/server/domain/permissions";
import { cn } from "@/lib/utils";

export type FinalsNavLink = {
  href: string;
  label: string;
  disabled?: boolean;
  title?: string;
};

export function buildFinalsControlNavLinks(params: {
  mode: "production" | "rehearsal";
  runId?: string;
  currentMatchId: string | null;
  monitorHint: string;
  /** Live Duel link is shown only for the Top-2 session (CK-V3); Top 8/Top 4 navigation is unchanged. */
  currentMatchCode?: string | null;
}): FinalsNavLink[] {
  const { mode, runId, currentMatchId, monitorHint, currentMatchCode } = params;
  const isDuelSession = currentMatchCode === "CK-V3";
  if (mode === "rehearsal" && runId) {
    return [
      {
        href: currentMatchId ? `/admin/finals-rehearsal/${runId}/man-hinh` : "#",
        label: "Màn hình (WebRTC)",
        disabled: !currentMatchId,
        title: monitorHint,
      },
      {
        href: `/admin/finals-rehearsal/${runId}/venue`,
        label: "Venue LED (REHEARSAL)",
        title: "Màn hình sân khấu — scoped rehearsal run, không dùng /stage/venue",
      },
      ...(isDuelSession
        ? [{ href: `/admin/finals-rehearsal/${runId}/duel`, label: "Live Duel (REHEARSAL)", title: "Top 2 — webcam + màn hình" }]
        : []),
      { href: `/admin/finals-rehearsal/${runId}/live-arena`, label: "Live Arena" },
      { href: `/admin/finals-rehearsal/${runId}/overlay`, label: "Overlay OBS" },
      { href: `/judge/finals-rehearsal/${runId}`, label: "Judge portal" },
    ];
  }
  return [
    {
      href: currentMatchId ? `/admin/bracket/${currentMatchId}/man-hinh` : "#",
      label: "Màn hình WebRTC",
      disabled: !currentMatchId,
      title: monitorHint,
    },
    {
      href: currentMatchId ? `/admin/bracket/${currentMatchId}` : "#",
      label: "Session CK",
      disabled: !currentMatchId,
      title: monitorHint,
    },
    ...(isDuelSession && currentMatchId
      ? [{ href: `/admin/bracket/${currentMatchId}/duel`, label: "Live Duel (Top 2)", title: "Webcam + màn hình, Preview/Program" }]
      : []),
    { href: "/stage/venue", label: "Venue" },
    { href: "/scoreboard", label: "Bảng đấu / Live Arena" },
    { href: "/overlay/current-match", label: "Overlay OBS" },
    { href: "/judge", label: "Judge portal" },
  ];
}

export function buildProductionBusinessNavLinks(roles: Role[]): FinalsNavLink[] {
  const links: FinalsNavLink[] = [];
  if (canManageGroupRankingBracket(roles)) {
    links.push({ href: "/admin/scoring", label: "Chấm điểm" });
  }
  if (hasPermission(roles, "settings:write")) {
    links.push({ href: "/admin/settings", label: "Cài đặt" });
  }
  return links;
}

type NavLink = FinalsNavLink;

function NavPill({ link }: { link: NavLink }) {
  if (link.disabled) {
    return (
      <span
        title={link.title ?? "Chưa có session"}
        className="cursor-not-allowed rounded-full bg-slate-200 px-3 py-1.5 text-sm text-slate-500"
      >
        {link.label}
      </span>
    );
  }
  return (
    <Link
      href={link.href}
      title={link.title}
      className="rounded-full bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-800 underline-offset-2 hover:bg-slate-200 hover:underline"
    >
      {link.label}
    </Link>
  );
}

export function FinalsControlNavigation({
  mode,
  runId,
  roles,
  currentMatchId,
  currentMatchCode,
}: {
  mode: "production" | "rehearsal";
  runId?: string;
  roles: Role[];
  currentMatchId: string | null;
  currentMatchCode: string | null;
}) {
  const monitorHint = currentMatchCode
    ? `Session hiện tại: ${currentMatchCode}`
    : "Chưa có session GROUP_RANKING — khởi tạo Finals trước khi mở màn hình.";

  const links = buildFinalsControlNavLinks({
    mode,
    runId,
    currentMatchId,
    monitorHint,
    currentMatchCode,
  });

  const businessLinks =
    mode === "production" ? buildProductionBusinessNavLinks(roles) : [];

  return (
    <nav className={cn("flex flex-col gap-2 sm:gap-3")}>
      <div className="flex flex-wrap gap-2">{links.map((link) => <NavPill key={link.label} link={link} />)}</div>
      {businessLinks.length > 0 ? (
        <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-2">
          {businessLinks.map((link) => <NavPill key={link.label} link={link} />)}
        </div>
      ) : null}
      {!currentMatchId ? (
        <p className="text-xs text-slate-500">{monitorHint}</p>
      ) : null}
    </nav>
  );
}
