import type { AuditionFormConfig } from "@/config/audition-content";
import { DEFAULT_AUDITION_FORM_CONFIG } from "@/config/audition-content";

type SubmissionVersionLike = {
  submissionTitle: string;
  problemStatement: string;
  targetUsers: string;
  solutionSummary: string;
  expectedImpact: string;
  geminiUsageSummary: string;
  promptingProcessSummary: string;
  technicalApproach: string;
  additionalNotes: string | null;
  introVideoUrl: string | null;
  deployedDemoUrl: string | null;
  repositoryUrl: string | null;
  designOrSlideUrl: string | null;
  geminiConversationShareUrl?: string | null;
  originalityDeclaration: boolean;
  permissionToReviewPrivateLinks: boolean;
  introVideoAssetId: string | null;
  supportingDocumentAssetId: string | null;
  sourceArchiveAssetId: string | null;
  promptLogAssetId: string | null;
} | null;

export type SubmissionContentField = {
  label: string;
  value: string;
  multiline?: boolean;
};

export type SubmissionContentLink = {
  label: string;
  href: string;
};

export type SubmissionContentFlag = {
  label: string;
  value: boolean;
};

export type SubmissionAssetRef = {
  label: string;
  assetId: string;
};

export type SubmissionContentView = {
  title: string;
  fields: SubmissionContentField[];
  links: SubmissionContentLink[];
  flags: SubmissionContentFlag[];
  assetRefs: SubmissionAssetRef[];
};

const ASSET_REFS: Array<{ key: keyof NonNullable<SubmissionVersionLike>; label: string }> = [
  { key: "introVideoAssetId", label: "Video giới thiệu (tệp)" },
  { key: "supportingDocumentAssetId", label: "Tài liệu hỗ trợ" },
  { key: "sourceArchiveAssetId", label: "Mã nguồn / archive" },
  { key: "promptLogAssetId", label: "Prompt log" },
];

const FIELD_MAPPINGS: Array<{
  key: keyof NonNullable<SubmissionVersionLike>;
  configKey: keyof AuditionFormConfig;
  multiline?: boolean;
  legacy?: boolean;
}> = [
  { key: "submissionTitle", configKey: "submissionTitle" },
  { key: "problemStatement", configKey: "submissionTitle", legacy: true },
  { key: "targetUsers", configKey: "targetUsers", multiline: true },
  { key: "solutionSummary", configKey: "solutionSummary", multiline: true },
  { key: "expectedImpact", configKey: "expectedImpact", multiline: true },
  { key: "geminiUsageSummary", configKey: "geminiUsageSummary", multiline: true },
  { key: "promptingProcessSummary", configKey: "promptingProcessSummary", multiline: true },
  { key: "technicalApproach", configKey: "technicalApproach", multiline: true },
];

const LINK_MAPPINGS: Array<{ key: keyof NonNullable<SubmissionVersionLike>; configKey: keyof AuditionFormConfig }> =
  [
    { key: "introVideoUrl", configKey: "introVideoUrl" },
    { key: "deployedDemoUrl", configKey: "deployedDemoUrl" },
    { key: "repositoryUrl", configKey: "repositoryUrl" },
    { key: "geminiConversationShareUrl", configKey: "geminiConversationShareUrl" },
  ];

/** Excel/ZIP manifest columns — same URL fields as Admin detail `Liên kết` (current version). */
export const SUBMISSION_EXTERNAL_LINK_EXPORT_COLUMNS = [
  { versionKey: "introVideoUrl" as const, columnKey: "intro_video_url" },
  { versionKey: "deployedDemoUrl" as const, columnKey: "demo_url" },
  { versionKey: "repositoryUrl" as const, columnKey: "repository_url" },
  { versionKey: "geminiConversationShareUrl" as const, columnKey: "gemini_conversation_url" },
  { versionKey: "designOrSlideUrl" as const, columnKey: "design_slide_url" },
];

export function submissionVersionExternalLinksForExport(
  version: SubmissionVersionLike,
): Record<string, string> {
  const links: Record<string, string> = {};
  for (const { versionKey, columnKey } of SUBMISSION_EXTERNAL_LINK_EXPORT_COLUMNS) {
    const raw = version?.[versionKey];
    links[columnKey] = typeof raw === "string" && raw.trim() ? raw.trim() : "";
  }
  return links;
}

export function buildSubmissionContentView(
  version: SubmissionVersionLike,
  formConfig: AuditionFormConfig = DEFAULT_AUDITION_FORM_CONFIG,
): SubmissionContentView {
  const fields: SubmissionContentField[] = [];

  for (const mapping of FIELD_MAPPINGS) {
    const value = String(version?.[mapping.key] ?? "");
    if (mapping.legacy) {
      if (!value.trim()) continue;
      fields.push({
        label: "Bài toán (dữ liệu cũ)",
        value,
        multiline: true,
      });
      continue;
    }
    fields.push({
      label: formConfig[mapping.configKey].label,
      value,
      multiline: mapping.multiline,
    });
  }

  if (version?.additionalNotes?.trim()) {
    fields.push({
      label: "Ghi chú bổ sung",
      value: version.additionalNotes,
      multiline: true,
    });
  }

  const linkCandidates = [
    ...LINK_MAPPINGS.map(({ key, configKey }) => ({
      label: formConfig[configKey].label,
      href: version?.[key] as string | null | undefined,
    })),
    { label: "URL slide / thiết kế", href: version?.designOrSlideUrl },
  ];

  const assetRefs: SubmissionAssetRef[] = version
    ? ASSET_REFS.flatMap(({ key, label }) => {
        const assetId = version[key];
        return typeof assetId === "string" && assetId ? [{ label, assetId }] : [];
      })
    : [];

  return {
    title: version?.submissionTitle ?? "Bài Audition",
    fields,
    links: linkCandidates
      .filter((link) => Boolean(link.href))
      .map((link) => ({ label: link.label, href: link.href! })),
    flags: [
      {
        label: formConfig.originalityDeclaration.label,
        value: version?.originalityDeclaration ?? false,
      },
      {
        label: "Cho phép reviewer xem liên kết riêng tư",
        value: version?.permissionToReviewPrivateLinks ?? false,
      },
    ],
    assetRefs,
  };
}
