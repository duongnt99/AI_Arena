import { formatDate } from "@/lib/dates";

export type FinalsShowcaseMeta = {
  dateLabel: string;
  venueLine: string;
  scheduleHref: string;
};

export const FINALS_SHOWCASE_META_FALLBACK: FinalsShowcaseMeta = {
  dateLabel: "03/11/2026",
  venueLine: "Đại học Quốc gia Hà Nội · 144 Xuân Thủy, Cầu Giấy, Hà Nội",
  scheduleHref: "/lich-trinh",
};

export type FinalsShowcaseTimelineInput = {
  id: string;
  title: string;
  description: string;
  startAt?: Date | string | null;
  endAt?: Date | string | null;
};

function extractVenueFromDescription(description: string): string | null {
  const normalized = description.replace(/\*\*/g, "");
  const lines = normalized.split("\n").map((line) => line.trim()).filter(Boolean);
  for (const line of lines) {
    const withoutBullet = line.replace(/^•\s*/, "");
    if (/địa điểm/i.test(withoutBullet)) {
      const afterLabel = withoutBullet.replace(/^[^:：]+[:：]\s*/i, "").trim();
      const nextParen = lines[lines.indexOf(line) + 1];
      if (nextParen && /^\(/.test(nextParen)) {
        return `${afterLabel} ${nextParen}`.replace(/\s+/g, " ").trim();
      }
      return afterLabel || null;
    }
  }
  return null;
}

function isFinalsEventMilestone(item: FinalsShowcaseTimelineInput): boolean {
  if (item.id === "final") return true;
  const title = item.title.normalize("NFC");
  if (/công\s*bố/i.test(title)) return false;
  return /chung\s*kết/i.test(title) && /trao\s*giải/i.test(title);
}

export function resolveFinalsShowcaseMeta(timeline: FinalsShowcaseTimelineInput[]): FinalsShowcaseMeta {
  const finalItem =
    timeline.find((item) => item.id === "final") ?? timeline.find(isFinalsEventMilestone);

  if (!finalItem) {
    return FINALS_SHOWCASE_META_FALLBACK;
  }

  const start = finalItem.startAt ? new Date(finalItem.startAt) : null;
  const dateLabel =
    start && !Number.isNaN(start.getTime()) ? formatDate(start) : FINALS_SHOWCASE_META_FALLBACK.dateLabel;

  const venueLine =
    extractVenueFromDescription(finalItem.description) ?? FINALS_SHOWCASE_META_FALLBACK.venueLine;

  return {
    dateLabel,
    venueLine,
    scheduleHref: FINALS_SHOWCASE_META_FALLBACK.scheduleHref,
  };
}
