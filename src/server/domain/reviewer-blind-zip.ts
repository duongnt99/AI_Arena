import type { SubmissionVersion } from "@prisma/client";
import { buildSubmissionAnswersTxt } from "@/lib/submission-version-export";
import { buildSubmissionLinksTxt } from "@/server/domain/submission-zip-folder-text";
import { sanitizeZipPathSegment } from "@/server/domain/admin-submission-export";

export function buildReviewerBlindZipFolderName(auditionCode: string): string {
  const safe = sanitizeZipPathSegment(auditionCode);
  return safe || "AUD-unknown";
}

/** Blind submission-info.txt: only anonymous code and participant-provided answers. */
export function buildReviewerBlindSubmissionInfoTxt(params: {
  auditionCode: string;
  submissionStatus: string;
  submittedAt: string;
  version: SubmissionVersion | null;
}): string {
  const header = [
    `Mã bài (AUD): ${params.auditionCode}`,
    `Trạng thái bài nộp: ${params.submissionStatus}`,
    `Thời điểm nộp (phiên bản được phân công): ${params.submittedAt || "—"}`,
    "",
    "=== Nội dung bài Audition ===",
    "",
  ].join("\n");
  return `${header}${buildSubmissionAnswersTxt(params.version)}\n`;
}

export function buildReviewerBlindZipTextFiles(params: {
  auditionCode: string;
  submissionStatus: string;
  submittedAt: string;
  version: SubmissionVersion | null;
}): { infoTxt: string; linksTxt: string; folderName: string } {
  const folderName = buildReviewerBlindZipFolderName(params.auditionCode);
  return {
    folderName,
    infoTxt: buildReviewerBlindSubmissionInfoTxt(params),
    linksTxt: buildSubmissionLinksTxt(params.version),
  };
}
