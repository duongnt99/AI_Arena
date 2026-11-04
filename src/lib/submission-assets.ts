import { prisma } from "@/lib/db/prisma";
import { signedGetUrl } from "@/lib/storage";
import type { SubmissionAssetRef } from "@/lib/submission-content";

export async function resolveSubmissionAssetViews(
  assetRefs: SubmissionAssetRef[],
  options?: { downloadFilename?: (index: number, originalFilename: string) => string },
) {
  if (assetRefs.length === 0) return [];

  const assets = await prisma.fileAsset.findMany({
    where: { id: { in: assetRefs.map((ref) => ref.assetId) } },
  });
  const assetMap = new Map(assets.map((asset) => [asset.id, asset]));

  return Promise.all(
    assetRefs.map(async ({ assetId, label }, index) => {
      const asset = assetMap.get(assetId);
      if (!asset) {
        return { label, filename: assetId, url: "#" };
      }
      const downloadFilename = options?.downloadFilename?.(index, asset.originalFilename);
      return {
        label,
        filename: downloadFilename ?? asset.originalFilename,
        url: await signedGetUrl(asset.objectKey, 3600, downloadFilename),
      };
    }),
  );
}
