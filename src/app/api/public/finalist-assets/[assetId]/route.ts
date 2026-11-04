import { NextResponse } from "next/server";
import { getObjectReadable } from "@/lib/storage";
import { prisma } from "@/lib/db/prisma";
import { getProductionCompetition } from "@/server/services/competition-service";
import { isFinalistPublicAssetPublished } from "@/server/services/finalist-public-profile-service";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ assetId: string }> },
) {
  const { assetId } = await context.params;
  const competition = await getProductionCompetition();
  if (!competition) return new NextResponse("Not found", { status: 404 });

  const allowed = await isFinalistPublicAssetPublished(assetId, {
    competitionId: competition.id,
    finalistPublicationEnabled: Boolean(competition.settings.finalistPublicationEnabled),
  });
  if (!allowed) return new NextResponse("Not found", { status: 404 });

  const asset = await prisma.fileAsset.findFirst({
    where: { id: assetId, deletedAt: null },
  });
  if (!asset) return new NextResponse("Not found", { status: 404 });

  const body = await getObjectReadable(asset.objectKey);
  return new NextResponse(body as unknown as BodyInit, {
    headers: {
      "Content-Type": asset.contentType,
      "Cache-Control": "public, max-age=300, stale-while-revalidate=600",
    },
  });
}
