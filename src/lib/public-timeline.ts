import { normalizeArenaCountrySpelling } from "@/lib/arena-country-display";
import { formatDate, formatDateTime } from "@/lib/dates";
import type { LandingTimelineItem } from "@/components/public/landing/landing-timeline";

export type PublicTimelineRecord = {
  id: string;
  title: string;
  description: string;
  startAt: Date | null;
  endAt: Date | null;
  statusLabel: string;
  displayOrder: number;
};

export const FALLBACK_PUBLIC_TIMELINE: PublicTimelineRecord[] = [
  {
    id: "launch",
    title: "Phát động & mở đơn",
    description:
      "Phát động cuộc thi và mở cổng đăng ký tham gia trực tuyến cho các sinh viên trên toàn quốc.",
    startAt: null,
    endAt: null,
    statusLabel: "15/09/2026",
    displayOrder: 0,
  },
  {
    id: "audition",
    title: "Vòng tuyển chọn",
    description:
      "• Đăng ký trực tuyến trên website.\n• Nộp video & thử thách vibe coding với **Google Gemini và Google AI Studio**.\n• **Top 8 đội xuất sắc nhất** tiến vào Chung kết.",
    startAt: null,
    endAt: null,
    statusLabel: "15/09 – 05/10/2026",
    displayOrder: 1,
  },
  {
    id: "finalists",
    title: "Công bố danh sách các đội vào vòng Chung kết",
    description: "Công bố 8 đội thi xuất sắc vào vòng Chung kết",
    startAt: null,
    endAt: null,
    statusLabel: "06/10 – 14/10/2026",
    displayOrder: 2,
  },
  {
    id: "final",
    title: "Chung kết & trao giải",
    description:
      "• **Địa điểm:** Đại học Quốc gia Hà Nội\n  (144 Xuân Thủy, Cầu Giấy, Hà Nội)\n• 8 đội sẽ tranh tài trực tiếp",
    startAt: null,
    endAt: null,
    statusLabel: "03/11/2026",
    displayOrder: 3,
  },
];

export function resolvePublicTimelineItems(stored: PublicTimelineRecord[]): PublicTimelineRecord[] {
  if (stored.length === 0) return FALLBACK_PUBLIC_TIMELINE;
  return [...stored].sort((a, b) => a.displayOrder - b.displayOrder || a.title.localeCompare(b.title));
}

export function toLandingTimelineItems(records: PublicTimelineRecord[]): LandingTimelineItem[] {
  return records.map((item) => ({
    id: item.id,
    dateLabel: item.startAt
      ? item.endAt
        ? `${formatDate(item.startAt)} – ${formatDate(item.endAt)}`
        : formatDate(item.startAt)
      : item.statusLabel,
    title: normalizeArenaCountrySpelling(item.title).toUpperCase(),
    description: normalizeArenaCountrySpelling(item.description),
  }));
}

export type ScheduleTimelineDetailItem = {
  id: string;
  title: string;
  description: string;
  statusLabel: string;
  startAtLabel: string | null;
  endAtLabel: string | null;
  displayOrder: number;
};

export function toScheduleTimelineDetails(records: PublicTimelineRecord[]): ScheduleTimelineDetailItem[] {
  return records.map((item) => ({
    id: item.id,
    title: normalizeArenaCountrySpelling(item.title),
    description: normalizeArenaCountrySpelling(item.description),
    statusLabel: item.statusLabel,
    startAtLabel: item.startAt ? formatDateTime(item.startAt) : null,
    endAtLabel: item.endAt ? formatDateTime(item.endAt) : null,
    displayOrder: item.displayOrder,
  }));
}
