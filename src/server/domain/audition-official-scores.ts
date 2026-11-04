import { createHash } from "node:crypto";
import Decimal from "decimal.js";
import { normalizeAuditionSubmissionCode } from "@/server/domain/audition-submission-code";

import { AUDITION_OFFICIAL_APPLY_CONFIRM } from "@/lib/audition-official-scores-constants";

export { AUDITION_OFFICIAL_APPLY_CONFIRM };
export const AUDITION_OFFICIAL_IMPORT_SHEET = "Diem_chuan";
export const AUDITION_OFFICIAL_EXPORT_SUMMARY_SHEET = "Tong_hop";
export const AUDITION_OFFICIAL_REVIEWER_MAP_SHEET = "Reviewer_sheet_map";

export const AUDITION_OFFICIAL_EXPORT_SUMMARY_HEADERS = [
  "ID",
  "Tên bài",
  "Tên đội",
  "Tên trường",
  "rv1_email",
  "rv1_score",
  "rv1_comments",
  "rv2_email",
  "rv2_score",
  "rv2_comments",
] as const;

export const AUDITION_OFFICIAL_EXPORT_REVIEWER_SHEET_HEADERS = [
  "ID",
  "Tên bài",
  "Tên đội",
  "Tên trường",
  "rv_email",
  "rv_score",
  "rv_comments",
] as const;

export const AUDITION_OFFICIAL_IMPORT_HEADERS = [
  "ID",
  "Tên bài",
  "Tên đội",
  "Điểm chuẩn cuối",
] as const;

const INVALID_SHEET_CHARS = /[:\\/?*[\]]/g;

export function reviewerEmailToExcelSheetName(email: string, taken: Set<string>): string {
  const local = email.trim().toLowerCase().split("@")[0] ?? "reviewer";
  let base = local.replace(INVALID_SHEET_CHARS, "_").replace(/\s+/g, "_");
  if (!base) base = "reviewer";
  base = base.slice(0, 28);
  let candidate = base;
  let suffix = 2;
  while (taken.has(candidate)) {
    const tail = `_${suffix}`;
    candidate = `${base.slice(0, 31 - tail.length)}${tail}`;
    suffix += 1;
  }
  taken.add(candidate);
  return candidate;
}

export function formatOfficialReviewComments(
  review: {
    overallComment: string;
    items: Array<{ comment: string; criterion?: { titleVi: string } }>;
  } | null,
): string {
  if (!review) return "";
  const parts: string[] = [];
  for (const item of review.items) {
    const text = item.comment?.trim();
    if (!text) continue;
    const label = item.criterion?.titleVi?.trim() || "Tiêu chí";
    parts.push(`[${label}] ${text}`);
  }
  const overall = review.overallComment?.trim();
  if (overall) parts.push(`[Tổng] ${overall}`);
  return parts.join("\n\n");
}

export function parseOfficialNormalizedScore(raw: string): { ok: true; value: string } | { ok: false; message: string } {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return { ok: false, message: "Thiếu điểm chuẩn cuối." };
  let decimal: Decimal;
  try {
    decimal = new Decimal(trimmed);
  } catch {
    return { ok: false, message: `Điểm không hợp lệ: ${raw}` };
  }
  if (!decimal.isFinite() || decimal.lt(0) || decimal.gt(100)) {
    return { ok: false, message: `Điểm phải trong khoảng 0–100: ${raw}` };
  }
  return { ok: true, value: decimal.toDecimalPlaces(4).toString() };
}

export type OfficialExportFingerprintRow = {
  submissionId: string;
  audCode: string;
  assignments: Array<{
    assignmentId: string;
    reviewerEmail: string;
    attemptNumber: number;
    totalNormalized: string;
  }>;
};

export function buildOfficialReviewSourceFingerprint(rows: OfficialExportFingerprintRow[]): string {
  const payload = rows
    .map((row) => {
      const reviews = row.assignments
        .map(
          (a) =>
            `${a.assignmentId}:${a.reviewerEmail}:${a.attemptNumber}:${a.totalNormalized}`,
        )
        .sort()
        .join("|");
      return `${row.submissionId}:${row.audCode}:${reviews}`;
    })
    .sort()
    .join("\n");
  return createHash("sha256").update(payload).digest("hex");
}

export function resolveSubmissionIdFromAudCode(
  rawId: string,
  eligible: Array<{ submissionId: string; audCode: string }>,
): string | null {
  const code = normalizeAuditionSubmissionCode(rawId);
  if (!code) return null;
  const match = eligible.find((row) => row.audCode === code);
  return match?.submissionId ?? null;
}

export function normalizeImportHeader(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\s+/g, " ");
}

export function importHeaderMatches(actual: string, expected: string): boolean {
  return normalizeImportHeader(actual) === normalizeImportHeader(expected);
}
