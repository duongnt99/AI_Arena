/** Legacy import bug stored Excel rich-text cells as "[object Object]". */
const CORRUPTED_OVERALL_COMMENT = "[object Object]";

export function isCorruptedOverallComment(value: string): boolean {
  return value.trim() === CORRUPTED_OVERALL_COMMENT;
}

/** Ensures reviewer UI and actions always work with a plain string. */
export function coerceReviewOverallComment(value: unknown): string {
  if (value == null) return "";
  if (typeof value !== "string") return "";
  if (isCorruptedOverallComment(value)) return "";
  return value;
}
