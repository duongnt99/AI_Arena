import { resolveFinalsShowcaseMeta } from "@/lib/finals-showcase-meta";
import { FinalistsShowcase } from "@/components/public/finalists/finalists-showcase";
import { getProductionCompetition } from "@/server/services/competition-service";
import { getPublicHomeData } from "@/server/services/content-service";
import { loadPublicFinalistShowcaseItems } from "@/server/services/public-finalists-showcase-service";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Top 8 Finalists",
  description:
    "Danh sách 8 đội vào Vòng Chung kết AI Arena Viet Nam 2026 — vinh danh các đội xuất sắc tại vòng tuyển chọn.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const [competition, homeData] = await Promise.all([getProductionCompetition(), getPublicHomeData()]);
  const publicationEnabled = Boolean(competition?.settings.finalistPublicationEnabled);
  const items = competition
    ? await loadPublicFinalistShowcaseItems({
        competitionId: competition.id,
        finalistPublicationEnabled: publicationEnabled,
      })
    : [];
  const meta = resolveFinalsShowcaseMeta(homeData?.timeline ?? []);

  return (
    <FinalistsShowcase
      items={items.map((item) => ({
        id: item.id,
        slug: item.slug,
        seed: item.seed,
        displayName: item.displayName,
        institutionPublic: item.institutionDisplay,
        teamImageUrl: item.teamImageUrl,
      }))}
      publicationEnabled={publicationEnabled}
      meta={meta}
    />
  );
}
