import { NextResponse } from "next/server";
import { getObjectReadable } from "@/lib/storage";
import { prisma } from "@/lib/db/prisma";
import { requirePermission } from "@/lib/auth/guards";
import { isFinalistPublicAssetForAdminPreview } from "@/server/services/finalist-public-profile-service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ assetId: string }> },
) {
  await requirePermission("finalist:manage");
  const { assetId } = await context.params;
  const finalistId = new URL(request.url).searchParams.get("finalistId");
  if (!finalistId) return new NextResponse("Bad request", { status: 400 });

  const allowed = await isFinalistPublicAssetForAdminPreview(assetId, finalistId);
  if (!allowed) return new NextResponse("Not found", { status: 404 });

  const asset = await prisma.fileAsset.findFirst({
    where: { id: assetId, deletedAt: null },
  });
  if (!asset) return new NextResponse("Not found", { status: 404 });

  const body = await getObjectReadable(asset.objectKey);
  return new NextResponse(body as unknown as BodyInit, {
    headers: {
      "Content-Type": asset.contentType,
      "Cache-Control": "private, no-store",
    },
  });
}
