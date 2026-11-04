import { addDays } from "date-fns";
import { formatInTimeZone, toZonedTime } from "date-fns-tz";
import { parseDeadline } from "@/server/domain/deadlines";
import { APP_TIMEZONE } from "@/lib/dates";
import { parseDatetimeLocalInput } from "@/lib/dates";

export type SubmissionGatePhase = "NOT_OPEN" | "OPEN" | "CLOSED";

export type SubmissionDeadlineSettings = {
  submissionOpenAt: string | null;
  submissionCloseAt: string | null;
  submissionEnabled: boolean;
};

export type SubmissionDeadlineOverride = {
  newDeadline: Date | string;
} | null;

export type SubmissionDeadlineView = {
  phase: SubmissionGatePhase;
  submissionEnabled: boolean;
  openAt: Date | null;
  globalCloseAt: Date | null;
  overrideCloseAt: Date | null;
  effectiveCloseAt: Date | null;
  hasOverride: boolean;
  /** Participant DRAFT/NEEDS_UPDATE may mutate when true (ignores submission status). */
  participantMutationsAllowed: boolean;
};

export function resolveEffectiveSubmissionCloseAt(params: {
  globalCloseAt: string | Date | null | undefined;
  override: SubmissionDeadlineOverride;
}): Date | null {
  const overrideAt = params.override ? parseDeadline(params.override.newDeadline) : null;
  if (overrideAt) return overrideAt;
  return parseDeadline(params.globalCloseAt);
}

export function buildSubmissionDeadlineView(params: {
  now: Date;
  settings: SubmissionDeadlineSettings;
  override: SubmissionDeadlineOverride;
}): SubmissionDeadlineView {
  const openAt = parseDeadline(params.settings.submissionOpenAt);
  const globalCloseAt = parseDeadline(params.settings.submissionCloseAt);
  const overrideCloseAt = params.override ? parseDeadline(params.override.newDeadline) : null;
  const effectiveCloseAt = resolveEffectiveSubmissionCloseAt({
    globalCloseAt: params.settings.submissionCloseAt,
    override: params.override,
  });
  const nowMs = params.now.getTime();

  if (!params.settings.submissionEnabled) {
    return {
      phase: "CLOSED",
      submissionEnabled: false,
      openAt,
      globalCloseAt,
      overrideCloseAt,
      effectiveCloseAt,
      hasOverride: Boolean(overrideCloseAt),
      participantMutationsAllowed: false,
    };
  }

  if (openAt && nowMs < openAt.getTime()) {
    return {
      phase: "NOT_OPEN",
      submissionEnabled: true,
      openAt,
      globalCloseAt,
      overrideCloseAt,
      effectiveCloseAt,
      hasOverride: Boolean(overrideCloseAt),
      participantMutationsAllowed: false,
    };
  }

  if (effectiveCloseAt && nowMs > effectiveCloseAt.getTime()) {
    return {
      phase: "CLOSED",
      submissionEnabled: true,
      openAt,
      globalCloseAt,
      overrideCloseAt,
      effectiveCloseAt,
      hasOverride: Boolean(overrideCloseAt),
      participantMutationsAllowed: false,
    };
  }

  return {
    phase: "OPEN",
    submissionEnabled: true,
    openAt,
    globalCloseAt,
    overrideCloseAt,
    effectiveCloseAt,
    hasOverride: Boolean(overrideCloseAt),
    participantMutationsAllowed: true,
  };
}

export function assertParticipantAuditionMutationsAllowed(view: SubmissionDeadlineView): void {
  if (!view.submissionEnabled) {
    throw new Error("Cổng nộp bài Audition đang đóng. Vui lòng liên hệ BTC nếu cần hỗ trợ.");
  }
  if (view.phase === "NOT_OPEN") {
    throw new Error("Chưa đến thời gian mở nộp bài Audition.");
  }
  if (view.phase === "CLOSED" || !view.participantMutationsAllowed) {
    throw new Error("Đã hết hạn nộp bài Audition.");
  }
}

export function validateNewSubmissionCloseAt(params: {
  newCloseAtIso: string;
  openAtIso: string | null;
  now: Date;
  label: string;
}): void {
  const closeAt = parseDeadline(params.newCloseAtIso);
  if (!closeAt) {
    throw new Error(`${params.label} không hợp lệ.`);
  }
  if (closeAt.getTime() <= params.now.getTime()) {
    throw new Error(`${params.label} phải sau thời điểm hiện tại.`);
  }
  const openAt = parseDeadline(params.openAtIso);
  if (openAt && closeAt.getTime() < openAt.getTime()) {
    throw new Error(`${params.label} phải sau hoặc trùng thời điểm mở nộp bài.`);
  }
}

/** Extend from a base instant by N calendar days in VN, ending 23:59:59 local. */
export function addDaysToSubmissionCloseLocalEnd(baseIso: string, days: number): string {
  const zoned = toZonedTime(new Date(baseIso), APP_TIMEZONE);
  const target = addDays(zoned, days);
  const dateStr = formatInTimeZone(target, APP_TIMEZONE, "yyyy-MM-dd");
  const iso = parseDatetimeLocalSubmissionClose(`${dateStr}T23:59`, "Hạn nộp Audition");
  if (!iso) throw new Error("Không tính được hạn mới.");
  return iso;
}

/**
 * Parses admin datetime-local for submission close.
 * - Supports `yyyy-MM-dd'T'HH:mm:ss` (step=1).
 * - `HH:mm` ending 23:59 normalizes to 23:59:59 local.
 */
export function parseDatetimeLocalSubmissionClose(value: string, label: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) {
    const [, time] = raw.split("T");
    if (time === "23:59") {
      return parseDatetimeLocalInput(`${raw}:59`, label);
    }
  }
  return parseDatetimeLocalInput(raw, label);
}

export function submissionGatePhaseLabel(phase: SubmissionGatePhase): string {
  switch (phase) {
    case "NOT_OPEN":
      return "CHƯA MỞ";
    case "OPEN":
      return "ĐANG MỞ";
    case "CLOSED":
      return "ĐÃ ĐÓNG";
  }
}
