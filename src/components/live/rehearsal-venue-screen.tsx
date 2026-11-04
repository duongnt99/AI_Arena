"use client";

import { VenueGroupRankingScreen } from "@/components/live/venue-group-ranking-screen";

export function RehearsalVenueScreen({ runId }: { runId: string }) {
  return <VenueGroupRankingScreen rehearsalRunId={runId} />;
}
