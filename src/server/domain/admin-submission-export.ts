import type { SubmissionStatus } from "@prisma/client";
import { AUDITION_EXCLUDED_REGISTRATION_STATUSES, AUDITION_REVIEW_PIPELINE } from "@/server/domain/audition-eligibility";

/** Submitted audition statuses eligible for admin export/download (never DRAFT). */
export const ADMIN_EXPORTABLE_SUBMISSION_STATUSES: SubmissionStatus[] = [
  ...(AUDITION_REVIEW_PIPELINE as unknown as SubmissionStatus[]),
];

export type AdminSubmissionExportEligibilityInput = {
  status: SubmissionStatus;
  deletedAt?: Date | null;
  currentVersionId: string | null;
  registrationStatus: string;
};

export function isAdminSubmissionExportEligible(input: AdminSubmissionExportEligibilityInput): boolean {
  if (input.deletedAt) return false;
  if (!input.currentVersionId) return false;
  if ((AUDITION_EXCLUDED_REGISTRATION_STATUSES as readonly string[]).includes(input.registrationStatus)) {
    return false;
  }
  return ADMIN_EXPORTABLE_SUBMISSION_STATUSES.includes(input.status);
}

export function sanitizeDownloadFilename(filename: string): string {
  const normalized = filename.replace(/\\/g, "/").trim();
  const leaf = normalized.split("/").filter(Boolean).pop() ?? "file";
  const cleaned = leaf.replace(/[\x00-\x1f"<>|?*]/g, "").replace(/^\.+/, "").slice(0, 200);
  return cleaned || "file";
}

export function sanitizeZipPathSegment(value: string): string {
  const slug = value
    .trim()
    .replace(/[\\/]+/g, "-")
    .replace(/\.\./g, "")
    .replace(/[\x00-\x1f"<>|?*:]/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || "unknown";
}

export function buildSubmissionZipFolderName(params: {
  auditionCode: string;
  teamCode: string | null;
  teamName: string;
}): string {
  const teamCode = sanitizeZipPathSegment(params.teamCode ?? "NO-TEAM");
  const teamName = sanitizeZipPathSegment(params.teamName);
  return `${params.auditionCode}__${teamCode}__${teamName}`;
}

export function allocateUniqueFilename(used: Set<string>, originalFilename: string): string {
  const safe = sanitizeDownloadFilename(originalFilename);
  if (!used.has(safe)) {
    used.add(safe);
    return safe;
  }
  const dot = safe.lastIndexOf(".");
  const stem = dot > 0 ? safe.slice(0, dot) : safe;
  const ext = dot > 0 ? safe.slice(dot) : "";
  for (let index = 2; index < 10_000; index += 1) {
    const candidate = `${stem} (${index})${ext}`;
    if (!used.has(candidate)) {
      used.add(candidate);
      return candidate;
    }
  }
  throw new Error("Quá nhiều tệp trùng tên trong cùng thư mục.");
}
