import { fromZonedTime } from "date-fns-tz";
import { APP_TIMEZONE } from "@/lib/dates";
import { parseDeadline } from "@/server/domain/deadlines";
import {
  buildSubmissionDeadlineView,
  type SubmissionDeadlineOverride,
  type SubmissionDeadlineSettings,
  type SubmissionGatePhase,
} from "@/server/domain/submission-deadline";

export type CountdownMilestone = "AUDITION" | "FINALS" | "FINALS_LIVE";

export type CompetitionCountdownCtaVariant =
  | "submit"
  | "submitted"
  | "closed"
  | "not_open"
  | "login_submit";

export type CompetitionCountdownModel = {
  milestone: CountdownMilestone;
  headline: string;
  targetAtIso: string;
  serverNowIso: string;
  phase: SubmissionGatePhase | "FINALS_UPCOMING" | "FINALS_LIVE";
  hasOverride: boolean;
  cta: {
    label: string;
    href: string;
    disabled: boolean;
    variant: CompetitionCountdownCtaVariant;
  };
};

/** Finals start — canonical: `Competition.settings.eventDate` (YYYY-MM-DD = 00:00:00 Asia/Ho_Chi_Minh). */
export function parseFinalsStartAt(eventDate: string | null | undefined): Date | null {
  const raw = eventDate?.trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = fromZonedTime(`${raw}T00:00:00`, APP_TIMEZONE);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return parseDeadline(raw);
}

export function remainingMsToTarget(now: Date, targetAtIso: string): number {
  const target = new Date(targetAtIso).getTime();
  if (Number.isNaN(target)) return 0;
  return Math.max(0, target - now.getTime());
}

export function splitRemainingMs(ms: number): {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
} {
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}

function isAuditionCountdownActive(
  now: Date,
  auditionView: ReturnType<typeof buildSubmissionDeadlineView>,
): boolean {
  if (!auditionView.submissionEnabled) return false;
  const close = auditionView.effectiveCloseAt;
  if (!close) return false;
  return now.getTime() <= close.getTime();
}

export function resolveCompetitionCountdownModel(params: {
  now: Date;
  settings: SubmissionDeadlineSettings & { eventDate: string | null };
  override: SubmissionDeadlineOverride;
  audience: "public" | "participant";
  submissionStatus?: string | null;
}): CompetitionCountdownModel | null {
  const serverNowIso = params.now.toISOString();
  const auditionView = buildSubmissionDeadlineView({
    now: params.now,
    settings: params.settings,
    override: params.override,
  });
  const finalsStart = parseFinalsStartAt(params.settings.eventDate);

  if (isAuditionCountdownActive(params.now, auditionView)) {
    const close = auditionView.effectiveCloseAt;
    if (!close) return null;
    return {
      milestone: "AUDITION",
      headline: "Hạn nộp hồ sơ vòng Audition:",
      targetAtIso: close.toISOString(),
      serverNowIso,
      phase: auditionView.phase,
      hasOverride: params.audience === "participant" && auditionView.hasOverride,
      cta: resolveAuditionCta({
        audience: params.audience,
        phase: auditionView.phase,
        submissionStatus: params.submissionStatus,
        participantMutationsAllowed: auditionView.participantMutationsAllowed,
      }),
    };
  }

  if (finalsStart && params.now.getTime() < finalsStart.getTime()) {
    return {
      milestone: "FINALS",
      headline: "Còn lại đến ngày Vòng Chung kết:",
      targetAtIso: finalsStart.toISOString(),
      serverNowIso,
      phase: "FINALS_UPCOMING",
      hasOverride: false,
      cta: resolveFinalsCta(params.audience),
    };
  }

  if (finalsStart && params.now.getTime() >= finalsStart.getTime()) {
    return {
      milestone: "FINALS_LIVE",
      headline: "Vòng Chung kết đang diễn ra",
      targetAtIso: finalsStart.toISOString(),
      serverNowIso,
      phase: "FINALS_LIVE",
      hasOverride: false,
      cta: resolveFinalsCta(params.audience),
    };
  }

  return null;
}

function resolveAuditionCta(params: {
  audience: "public" | "participant";
  phase: SubmissionGatePhase;
  submissionStatus?: string | null;
  participantMutationsAllowed: boolean;
}): CompetitionCountdownModel["cta"] {
  if (params.audience === "public") {
    return {
      label: "Nộp dự án ngay →",
      href: "/dang-nhap?callbackUrl=/dashboard/audition",
      disabled: params.phase === "CLOSED" || params.phase === "NOT_OPEN",
      variant: "login_submit",
    };
  }

  const status = params.submissionStatus ?? "DRAFT";
  if (status === "SUBMITTED" || status === "UNDER_REVIEW" || status === "SCORED" || status === "LOCKED") {
    return {
      label: "Đã nộp bài",
      href: "/dashboard/bien-nhan",
      disabled: true,
      variant: "submitted",
    };
  }
  if (params.phase === "NOT_OPEN") {
    return {
      label: "Chưa mở",
      href: "/dashboard/audition",
      disabled: true,
      variant: "not_open",
    };
  }
  if (params.phase === "CLOSED" || !params.participantMutationsAllowed) {
    return {
      label: "Đã hết hạn",
      href: "/dashboard/audition",
      disabled: true,
      variant: "closed",
    };
  }
  return {
    label: "Nộp dự án ngay →",
    href: "/dashboard/audition",
    disabled: false,
    variant: "submit",
  };
}

function resolveFinalsCta(audience: "public" | "participant"): CompetitionCountdownModel["cta"] {
  const href = audience === "public" ? "/lich-trinh" : "/dashboard/thi-truc-tiep";
  return {
    label: "Xem lịch Chung kết →",
    href,
    disabled: false,
    variant: "submit",
  };
}
