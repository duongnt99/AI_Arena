import { PublicSchedulePage } from "@/components/public/schedule/public-schedule-page";
import { resolvePublicTimelineItems, toScheduleTimelineDetails } from "@/lib/public-timeline";
import { getPublicHomeData } from "@/server/services/content-service";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Lịch trình" };

export const dynamic = "force-dynamic";

export default async function Page() {
  const data = await getPublicHomeData();
  const stored =
    data?.timeline.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      startAt: item.startAt,
      endAt: item.endAt,
      statusLabel: item.statusLabel,
      displayOrder: item.displayOrder,
    })) ?? [];
  const items = toScheduleTimelineDetails(resolvePublicTimelineItems(stored));
  return <PublicSchedulePage items={items} />;
}
