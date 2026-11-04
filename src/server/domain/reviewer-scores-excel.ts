import type ExcelJS from "exceljs";
import {
  excelCellText,
  normalizeAuditionSubmissionCode,
} from "@/server/domain/audition-submission-code";
import {
  computeReviewTotalNormalized,
  validateCriterionRawScore,
  type ReviewCriterionRule,
} from "@/server/domain/review-scoring";

export const REVIEWER_SCORES_SHEET = "Scores";
export const REVIEWER_RUBRIC_META_SHEET = "RubricMeta";

export const REVIEWER_SCORE_HEADER_CODE = "submission_code";
export const REVIEWER_SCORE_HEADER_COMMENT = "reviewer_comment";
export const REVIEWER_SCORE_HEADER_STATUS = "assignment_status";
export const REVIEWER_SCORE_HEADER_TOTAL_REF = "total_score_reference";

export function scoreColumnKey(criterionCode: string): string {
  return `score_${criterionCode.trim().toUpperCase()}`;
}

export function scoreColumnHeader(titleVi: string, weight: string | number): string {
  const w = typeof weight === "number" ? weight : Number(weight);
  const pct = Number.isFinite(w) ? w : weight;
  return `${titleVi} (${pct}%)`;
}

export function excelSafeExportText(value: unknown): string {
  const text = excelCellText(value);
  if (/^[=+\-@]/.test(text)) {
    return `'${text}`;
  }
  return text;
}

export function normalizeScoreSheetHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "_");
}

type ExcelRichTextPart = { text?: string };

function isRichTextCell(
  value: object,
): value is { richText: ExcelRichTextPart[] } {
  return "richText" in value && Array.isArray((value as { richText: unknown }).richText);
}

/**
 * Converts ExcelJS cell values (including rich text) to plain UTF-8 text for import.
 * Preserves newlines inside richText runs; does not stringify object shells.
 */
export function excelWorksheetCellToPlainText(raw: ExcelJS.CellValue): string {
  if (raw === null || raw === undefined) return "";
  if (typeof raw === "string") return raw;
  if (typeof raw === "number" && Number.isFinite(raw)) return String(raw);
  if (typeof raw === "boolean") return String(raw);
  if (raw instanceof Date) return raw.toISOString();
  if (typeof raw === "object") {
    if (isRichTextCell(raw)) {
      return raw.richText
        .map((part) => (part && typeof part.text === "string" ? part.text : ""))
        .join("");
    }
    if ("text" in raw && typeof (raw as { text: unknown }).text === "string") {
      return (raw as { text: string }).text;
    }
    if ("result" in raw) {
      return excelWorksheetCellToPlainText((raw as { result: ExcelJS.CellValue }).result);
    }
    if ("sharedFormula" in raw || "formula" in raw) {
      const result = (raw as { result?: ExcelJS.CellValue }).result;
      if (result !== undefined) return excelWorksheetCellToPlainText(result);
    }
  }
  return "";
}

export function parseWorksheetCellText(raw: ExcelJS.CellValue): string {
  return excelWorksheetCellToPlainText(raw).trim();
}

export function isFormulaInjectionRisk(text: string): boolean {
  return /^[=+\-@]/.test(text.trim());
}

export function excelColumnLetter(columnIndex: number): string {
  let n = columnIndex;
  let result = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

export function buildTotalScoreReferenceFormula(params: {
  rowNumber: number;
  criteria: Array<ReviewCriterionRule & { code: string; weight: string }>;
  scoreColumnIndexes: number[];
}): string {
  const parts = params.criteria.map((criterion, index) => {
    const col = excelColumnLetter(params.scoreColumnIndexes[index]);
    const min = Number(criterion.minScore);
    const max = Number(criterion.maxScore);
    const weight = Number(criterion.weight);
    if (!Number.isFinite(min) || !Number.isFinite(max) || max === min || !Number.isFinite(weight)) {
      return "0";
    }
    return `((${col}${params.rowNumber}-${min})/(${max}-${min})*${weight})`;
  });
  return `=${parts.join("+")}`;
}

export function computeBackendTotalDisplay(
  items: { criterionId: string; rawScore: string }[],
  criteria: Array<ReviewCriterionRule & { weight: string }>,
): string {
  try {
    const total = computeReviewTotalNormalized(items, criteria);
    return total.toDecimalPlaces(4).toString();
  } catch {
    return "";
  }
}

export function validateImportedScoresForCriteria(
  scoresByCriterionId: Map<string, string>,
  criteria: ReviewCriterionRule[],
): string | null {
  for (const criterion of criteria) {
    const raw = scoresByCriterionId.get(criterion.id) ?? "";
    const message = validateCriterionRawScore(raw, criterion);
    if (message) return message;
  }
  return null;
}

export function rowHasAnyScoreOrComment(
  scores: string[],
  comment: string,
): boolean {
  if (comment.trim()) return true;
  return scores.some((value) => value.trim().length > 0);
}

export function normalizeAuditionCodeInput(value: string): string {
  const normalized = normalizeAuditionSubmissionCode(value);
  if (normalized) return normalized;
  const trimmed = value.trim();
  if (!trimmed) return "";
  return normalizeAuditionSubmissionCode(`AUD-${trimmed.replace(/^AUD-/i, "")}`);
}
