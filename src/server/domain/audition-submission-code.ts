import { createHash } from "node:crypto";

const CODE_PREFIX = "AUD-";
const SHORT_HEX_LENGTH = 10;

/**
 * Canonical form for matching imported Excel codes to system assignment codes.
 * System codes use lowercase hex (see toAuditionSubmissionCode); imports may vary case.
 */
export function normalizeAuditionSubmissionCode(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const suffix = trimmed.replace(/^AUD-/i, "").trim();
  if (!suffix) return "";
  return `${CODE_PREFIX}${suffix.toLowerCase()}`;
}

function auditionDigestHex(submissionId: string): string {
  return createHash("sha256").update(`ai-arena-audition-v2:${submissionId}`).digest("hex");
}

/** Stable anonymous code for one submission. Unique across the current production set. */
export function toAuditionSubmissionCode(submissionId: string): string {
  return `${CODE_PREFIX}${auditionDigestHex(submissionId).slice(0, SHORT_HEX_LENGTH)}`;
}

/**
 * Assigns a code per submission id.
 * The short code is a pure hash. If two ids share that prefix, later ids (sorted)
 * take a longer slice of their own digest so the map stays unique and export does not fail.
 */
export function assignAuditionSubmissionCodes(submissionIds: string[]): Map<string, string> {
  const idToCode = new Map<string, string>();
  const taken = new Set<string>();
  for (const submissionId of [...new Set(submissionIds)].sort()) {
    const hex = auditionDigestHex(submissionId);
    let code = `${CODE_PREFIX}${hex.slice(0, SHORT_HEX_LENGTH)}`;
    if (taken.has(code)) {
      for (let length = SHORT_HEX_LENGTH + 2; length <= hex.length; length += 2) {
        const candidate = `${CODE_PREFIX}${hex.slice(0, length)}`;
        if (!taken.has(candidate)) {
          code = candidate;
          break;
        }
      }
    }
    taken.add(code);
    idToCode.set(submissionId, code);
  }
  return idToCode;
}

export function buildAuditionSubmissionCodeMap(submissionIds: string[]): {
  codeToSubmissionId: Map<string, string>;
  idToCode: Map<string, string>;
  duplicateCodes: string[];
} {
  const idToCode = assignAuditionSubmissionCodes(submissionIds);
  const codeToSubmissionId = new Map<string, string>();
  for (const [submissionId, code] of idToCode) {
    codeToSubmissionId.set(code, submissionId);
  }
  return { codeToSubmissionId, idToCode, duplicateCodes: [] };
}

export function neutralAttachmentFilename(
  auditionCode: string,
  index: number,
  originalFilename: string,
): string {
  const ext = originalFilename.includes(".")
    ? originalFilename.slice(originalFilename.lastIndexOf("."))
    : "";
  return `${auditionCode}-document-${index + 1}${ext}`;
}

/** Excel cells must be plain strings. Prisma objects and nulls become empty text. */
export function excelCellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "bigint") return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    const text = String(value);
    return text === "[object Object]" ? "" : text;
  }
  return "";
}
