import type { SubmissionVersion } from "@prisma/client";
import { buildSubmissionAnswersTxt } from "@/lib/submission-version-export";
import {
  SUBMISSION_EXTERNAL_LINK_EXPORT_COLUMNS,
  submissionVersionExternalLinksForExport,
} from "@/lib/submission-content";
import { DEFAULT_AUDITION_FORM_CONFIG } from "@/config/audition-content";

const LINK_LABEL_BY_COLUMN: Record<string, string> = {
  intro_video_url: DEFAULT_AUDITION_FORM_CONFIG.introVideoUrl.label,
  demo_url: DEFAULT_AUDITION_FORM_CONFIG.deployedDemoUrl.label,
  repository_url: DEFAULT_AUDITION_FORM_CONFIG.repositoryUrl.label,
  gemini_conversation_url: DEFAULT_AUDITION_FORM_CONFIG.geminiConversationShareUrl.label,
  design_slide_url: "URL slide / thiết kế",
};

export type SubmissionZipInfoInput = {
  auditionCode: string;
  registrationCode: string;
  teamCode: string;
  teamName: string;
  submissionTitle: string;
  status: string;
  submittedAt: string;
  leaderName: string;
  leaderEmail: string;
  institutionCode: string;
  institutionName: string;
  version: SubmissionVersion | null;
};

export function buildSubmissionInfoTxt(input: SubmissionZipInfoInput): string {
  const header = [
    `Mã bài (AUD): ${input.auditionCode}`,
    `Mã hồ sơ đăng ký: ${input.registrationCode}`,
    `Mã đội: ${input.teamCode || "—"}`,
    `Tên đội: ${input.teamName}`,
    `Trạng thái bài nộp: ${input.status}`,
    `Thời điểm nộp: ${input.submittedAt || "—"}`,
    `Nhóm trưởng / chủ hồ sơ: ${input.leaderName}`,
    `Email: ${input.leaderEmail}`,
    `Mã trường (chuẩn hóa): ${input.institutionCode || "—"}`,
    `Trường / đơn vị: ${input.institutionName || "—"}`,
    "",
    "=== Nội dung bài Audition (phiên bản hiện tại) ===",
    "",
  ].join("\n");
  return `${header}${buildSubmissionAnswersTxt(input.version)}\n`;
}

export function buildSubmissionLinksTxt(version: SubmissionVersion | null): string {
  const exported = submissionVersionExternalLinksForExport(version);
  const entries = SUBMISSION_EXTERNAL_LINK_EXPORT_COLUMNS
    .map(({ columnKey }) => ({
      label: LINK_LABEL_BY_COLUMN[columnKey] ?? columnKey,
      url: exported[columnKey] ?? "",
    }))
    .filter((entry) => entry.url.length > 0);

  if (entries.length === 0) {
    return "Không có liên kết ngoài trong phiên bản hiện tại.\n";
  }

  return `${entries.map((entry) => `${entry.label}\n${entry.url}`).join("\n\n")}\n`;
}
