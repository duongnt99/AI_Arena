import { VenueGroupRankingScreen } from "@/components/live/venue-group-ranking-screen";
import { StageVenueProductionBanner } from "@/components/live/stage-venue-production-banner";

export default function StageVenuePage() {
  return (
    <main className="min-h-screen bg-slate-100 p-2 md:p-4">
      <StageVenueProductionBanner />
      <VenueGroupRankingScreen />
    </main>
  );
}
