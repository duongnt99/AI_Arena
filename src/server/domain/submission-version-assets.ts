import type { SubmissionVersion } from "@prisma/client";

export const SUBMISSION_VERSION_ASSET_KEYS = [
  "introVideoAssetId",
  "supportingDocumentAssetId",
  "sourceArchiveAssetId",
  "promptLogAssetId",
] as const satisfies ReadonlyArray<keyof SubmissionVersion>;

export function collectSubmissionVersionAssetIds(version: SubmissionVersion | null | undefined): string[] {
  if (!version) return [];
  return SUBMISSION_VERSION_ASSET_KEYS.flatMap((key) => {
    const id = version[key];
    return typeof id === "string" && id ? [id] : [];
  });
}

export function countSubmissionVersionAttachments(version: SubmissionVersion | null | undefined): number {
  return collectSubmissionVersionAssetIds(version).length;
}

export function submissionVersionReferencesAsset(
  version: SubmissionVersion | null | undefined,
  assetId: string,
): boolean {
  return collectSubmissionVersionAssetIds(version).includes(assetId);
}
