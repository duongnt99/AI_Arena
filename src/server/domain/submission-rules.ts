import type { AuditionFormConfig, AuditionFormFieldKey } from "@/config/audition-content";
import {
  DEFAULT_AUDITION_FORM_CONFIG,
  isAuditionHttpsOnlyUrlField,
  isAuditionUrlField,
} from "@/config/audition-content";

export type SubmissionSettings = {
  auditionVideoMode: "URL" | "UPLOAD" | "EITHER";
  auditionVideoRequired: boolean;
  demoUrlRequired: boolean;
  repositoryUrlRequired: boolean;
  documentUploadRequired: boolean;
  promptLogRequired: boolean;
};

export type SubmissionDraft = {
  submissionTitle: string;
  problemStatement: string;
  targetUsers: string;
  solutionSummary: string;
  expectedImpact: string;
  geminiUsageSummary: string;
  promptingProcessSummary: string;
  technicalApproach: string;
  introVideoUrl?: string | null;
  introVideoAssetId?: string | null;
  deployedDemoUrl?: string | null;
  repositoryUrl?: string | null;
  geminiConversationShareUrl?: string | null;
  supportingDocumentAssetId?: string | null;
  promptLogAssetId?: string | null;
  originalityDeclaration: boolean;
};

export const SUBMISSION_URL_FORMAT_HINT = "https://example.com/...";

const FIELD_VALUE_GETTERS: Record<
  AuditionFormFieldKey,
  (draft: SubmissionDraft) => string | boolean | null | undefined
> = {
  submissionTitle: (draft) => draft.submissionTitle,
  targetUsers: (draft) => draft.targetUsers,
  solutionSummary: (draft) => draft.solutionSummary,
  expectedImpact: (draft) => draft.expectedImpact,
  technicalApproach: (draft) => draft.technicalApproach,
  geminiUsageSummary: (draft) => draft.geminiUsageSummary,
  promptingProcessSummary: (draft) => draft.promptingProcessSummary,
  introVideoUrl: (draft) => draft.introVideoUrl,
  deployedDemoUrl: (draft) => draft.deployedDemoUrl,
  repositoryUrl: (draft) => draft.repositoryUrl,
  geminiConversationShareUrl: (draft) => draft.geminiConversationShareUrl,
  originalityDeclaration: (draft) => draft.originalityDeclaration,
};

export function isValidSubmissionUrl(value: string | null | undefined): boolean {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return false;
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const url = new URL(trimmed);
    return (url.protocol === "http:" || url.protocol === "https:") && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function isValidHttpsSubmissionUrl(value: string | null | undefined): boolean {
  if (!isValidSubmissionUrl(value)) return false;
  try {
    return new URL(String(value).trim()).protocol === "https:";
  } catch {
    return false;
  }
}

function isFieldEffectivelyRequired(
  config: AuditionFormConfig[AuditionFormFieldKey],
): boolean {
  return config.visible && config.required;
}

export function validateSubmissionRequiredFields(
  draft: SubmissionDraft,
  settings: SubmissionSettings,
  formConfig: AuditionFormConfig = DEFAULT_AUDITION_FORM_CONFIG,
): string[] {
  const errors: string[] = [];

  for (const [key, config] of Object.entries(formConfig) as Array<
    [AuditionFormFieldKey, AuditionFormConfig[AuditionFormFieldKey]]
  >) {
    if (!config.visible) continue;

    const value = FIELD_VALUE_GETTERS[key](draft);

    if (key === "originalityDeclaration") {
      if (isFieldEffectivelyRequired(config) && !value) {
        errors.push("Cần cam kết tính nguyên gốc của bài dự thi.");
      }
      continue;
    }

    const text = String(value ?? "").trim();

    if (isFieldEffectivelyRequired(config)) {
      if (!text) {
        errors.push(`Thiếu ${config.label}.`);
        continue;
      }
    }

    if (!text) continue;

    if (isAuditionUrlField(key)) {
      const urlValid = isAuditionHttpsOnlyUrlField(key)
        ? isValidHttpsSubmissionUrl(text)
        : isValidSubmissionUrl(text);
      if (!urlValid) {
        errors.push(
          isAuditionHttpsOnlyUrlField(key)
            ? `${config.label} phải là URL HTTPS hợp lệ (ví dụ: https://gemini.google.com/share/...).`
            : `${config.label} không hợp lệ. Vui lòng dùng định dạng ${SUBMISSION_URL_FORMAT_HINT}`,
        );
      }
      if (text.length > config.maxLength) {
        errors.push(`${config.label} vượt quá ${config.maxLength} ký tự.`);
      }
      continue;
    }

    if (text.length > config.maxLength) {
      errors.push(`${config.label} vượt quá ${config.maxLength} ký tự.`);
    }
  }

  if (settings.auditionVideoRequired) {
    const videoConfig = formConfig.introVideoUrl;
    if (videoConfig.visible) {
      const hasUrl = isValidSubmissionUrl(draft.introVideoUrl);
      const hasUpload = Boolean(draft.introVideoAssetId);
      if (settings.auditionVideoMode === "UPLOAD" && !hasUpload && !hasUrl) {
        errors.push("Cần tải lên video giới thiệu.");
      } else if (settings.auditionVideoMode === "EITHER" && !hasUrl && !hasUpload) {
        errors.push("Cần video giới thiệu (URL hoặc tệp tải lên).");
      }
    }
  }

  if (settings.documentUploadRequired && !draft.supportingDocumentAssetId) {
    errors.push("Cần tệp tài liệu hỗ trợ.");
  }
  if (settings.promptLogRequired && !draft.promptLogAssetId) {
    errors.push("Cần nhật ký prompt.");
  }

  return errors;
}

export const BLOCKED_UPLOAD_EXTENSIONS = [
  ".exe",
  ".bat",
  ".cmd",
  ".com",
  ".msi",
  ".dll",
  ".sh",
  ".bash",
  ".zsh",
  ".ps1",
  ".jar",
  ".app",
  ".dmg",
  ".pkg",
];

export const BLOCKED_UPLOAD_MIME_TYPES = [
  "application/x-msdownload",
  "application/x-executable",
  "application/x-dosexec",
  "application/x-sh",
  "application/java-archive",
];

export function isForbiddenUpload(params: {
  filename: string;
  mimeType: string;
  allowedMimeTypes: string[];
  maxBytes: number;
  sizeBytes: number;
}): { ok: boolean; message?: string } {
  const lower = params.filename.toLowerCase();
  if (BLOCKED_UPLOAD_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return { ok: false, message: "Không cho phép tải lên tệp thực thi." };
  }
  if (BLOCKED_UPLOAD_MIME_TYPES.includes(params.mimeType)) {
    return { ok: false, message: "Loại tệp không được phép." };
  }
  if (!params.allowedMimeTypes.includes(params.mimeType)) {
    return { ok: false, message: "MIME type không nằm trong danh sách cho phép." };
  }
  if (params.sizeBytes > params.maxBytes) {
    return { ok: false, message: "Tệp vượt quá dung lượng tối đa." };
  }
  return { ok: true };
}
