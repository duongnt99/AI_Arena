import { LandingBackground } from "@/components/public/landing/landing-background";
import { LandingChampionStory } from "@/components/public/landing/landing-champion-story";
import {
  LandingFinalSection,
  type LandingCriterion,
} from "@/components/public/landing/landing-final-section";
import { parseLandingFinalFormat } from "@/config/landing-final-format";
import { DEFAULT_FAQ_ITEMS, LandingFaq } from "@/components/public/landing/landing-faq";
import { LandingHero } from "@/components/public/landing/landing-hero";
import { LandingLivestream } from "@/components/public/landing/landing-livestream";
import { LandingOrganizers } from "@/components/public/landing/landing-organizers";
import { LandingPrizeSection } from "@/components/public/landing/landing-prize-section";
import { parseLandingPrizeContent } from "@/config/landing-prizes";
import { LandingResources } from "@/components/public/landing/landing-resources";
import { LandingTimeline } from "@/components/public/landing/landing-timeline";
import { LandingTopFinalistsSection } from "@/components/public/landing/landing-top-finalists-section";
import { landingResourcesFromSettings } from "@/config/landing-resources";
import { resolvePublicTimelineItems, toLandingTimelineItems } from "@/lib/public-timeline";
import { getPublicHomeData } from "@/server/services/content-service";
import { loadPublicFinalistShowcaseItems } from "@/server/services/public-finalists-showcase-service";

const FALLBACK_CRITERIA: LandingCriterion[] = [
  {
    id: "kha-thi",
    weight: "40",
    title: "Tính khả thi",
    description: "Mức độ hoạt động của sản phẩm; tính hoàn thiện; khả năng sử dụng và trải nghiệm.",
    color: "#1a73e8",
    bgLight: "#e8f0fe",
  },
  {
    id: "sang-tao",
    weight: "30",
    title: "Tính sáng tạo",
    description: "Tính mới của ý tưởng và cách khai thác AI.",
    color: "#b06000",
    bgLight: "#fef7e0",
  },
  {
    id: "tac-dong",
    weight: "30",
    title: "Tiềm năng tác động",
    description: "Mức độ giải quyết đúng bài toán và khả năng mở rộng.",
    color: "#137333",
    bgLight: "#e6f4ea",
  },
];

export default async function HomePage() {
  const data = await getPublicHomeData();
  const settings = data?.competition.settings;

  const rubricCriteria = (data?.rubric?.criteria ?? []).map((criterion, index) => {
    const fallback = FALLBACK_CRITERIA[index % FALLBACK_CRITERIA.length];
    return {
      id: criterion.id,
      weight: criterion.weight.toString(),
      title: criterion.titleVi,
      description: criterion.description,
      color: fallback.color,
      bgLight: fallback.bgLight,
    };
  });
  const criteria = rubricCriteria.length > 0 ? rubricCriteria : FALLBACK_CRITERIA;

  const storedTimeline =
    data?.timeline.map((item) => ({
      id: item.id,
      title: item.title,
      description: item.description,
      startAt: item.startAt,
      endAt: item.endAt,
      statusLabel: item.statusLabel,
      displayOrder: item.displayOrder,
    })) ?? [];
  const timeline = toLandingTimelineItems(resolvePublicTimelineItems(storedTimeline));

  const finalistItems = data?.competition
    ? await loadPublicFinalistShowcaseItems({
        competitionId: data.competition.id,
        finalistPublicationEnabled: data.competition.settings.finalistPublicationEnabled,
      })
    : [];

  const faqItems =
    data?.faqs?.length
      ? data.faqs.map((faq) => ({
          id: faq.id,
          question: faq.question,
          answerMarkdown: faq.answerMarkdown,
        }))
      : DEFAULT_FAQ_ITEMS;

  const resourcesContent = settings
    ? landingResourcesFromSettings(settings)
    : landingResourcesFromSettings({
        landingResourcesTitle: "",
        landingResourcesFeaturedBadge: "",
        landingResourcesFeaturedTitle: "",
        landingResourcesFeaturedDescription: "",
        landingResourcesHandbookUrl: "",
        landingResourcesGuideUrl: "",
        landingResourcesGridTitle: "",
        landingResourcesGridDescription: "",
        landingResourceLinks: [],
      });

  const finalFormat = parseLandingFinalFormat(settings?.landingFinalFormat);

  return (
    <div className="landing-shell relative isolate min-h-screen overflow-hidden bg-[#fcf9f8]">
      <LandingBackground />
      <div className="relative z-10">
        <LandingHero introductionText={settings?.fullDescription} />
        <LandingLivestream />
        <LandingChampionStory />
        <LandingTimeline items={timeline} />
        <LandingTopFinalistsSection
          items={finalistItems}
          publicationEnabled={Boolean(settings?.finalistPublicationEnabled)}
        />
        <LandingFinalSection format={finalFormat} criteria={criteria} />
        <LandingPrizeSection
          content={parseLandingPrizeContent(settings?.landingPrizeContent)}
        />
        <LandingResources content={resourcesContent} />
        <LandingFaq items={faqItems} />
        <LandingOrganizers />
      </div>
    </div>
  );
}
