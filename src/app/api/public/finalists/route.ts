import { NextResponse } from "next/server";
import { getProductionCompetition } from "@/server/services/competition-service";
import { loadPublicFinalistShowcaseItems } from "@/server/services/public-finalists-showcase-service";

export async function GET() {
  const competition = await getProductionCompetition();
  if (!competition?.settings.finalistPublicationEnabled) {
    return NextResponse.json({ items: [] });
  }
  const items = await loadPublicFinalistShowcaseItems({
    competitionId: competition.id,
    finalistPublicationEnabled: true,
  });
  return NextResponse.json(
    {
      items: items.map((item) => ({
        displayName: item.displayName,
        institution: item.institutionDisplay,
        seed: item.seed,
      })),
    },
    {
      headers: {
        "Cache-Control": "public, max-age=0, s-maxage=2, stale-while-revalidate=5",
      },
    },
  );
}
