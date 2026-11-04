import type { SubmissionVersion } from "@prisma/client";
import type { AuditionFormConfig } from "@/config/audition-content";
import { DEFAULT_AUDITION_FORM_CONFIG } from "@/config/audition-content";
import { excelCellText } from "@/server/domain/audition-submission-code";
import {
  buildSubmissionContentView,
  SUBMISSION_EXTERNAL_LINK_EXPORT_COLUMNS,
  submissionVersionExternalLinksForExport,
} from "@/lib/submission-content";

/** Current-version text fields aligned with participant form + Admin detail (non-legacy). */
export const SUBMISSION_VERSION_TEXT_EXPORT_SPECS: ReadonlyArray<{
  versionKey: keyof SubmissionVersion;
  columnKey: string;
  configKey: keyof AuditionFormConfig | null;
  wrap: boolean;
  legacy?: boolean;
  fixedLabel?: string;
}> = [
  { versionKey: "submissionTitle", columnKey: "submission_title", configKey: "submissionTitle", wrap: false },
  {
    versionKey: "targetUsers",
    columnKey: "target_users",
    configKey: "targetUsers",
    wrap: true,
  },
  {
    versionKey: "solutionSummary",
    columnKey: "solution_summary",
    configKey: "solutionSummary",
    wrap: true,
  },
  {
    versionKey: "expectedImpact",
    columnKey: "expected_impact",
    configKey: "expectedImpact",
    wrap: true,
  },
  {
    versionKey: "technicalApproach",
    columnKey: "technical_approach",
    configKey: "technicalApproach",
    wrap: true,
  },
  {
    versionKey: "geminiUsageSummary",
    columnKey: "gemini_usage_summary",
    configKey: "geminiUsageSummary",
    wrap: true,
  },
  {
    versionKey: "promptingProcessSummary",
    columnKey: "prompting_process_summary",
    configKey: "promptingProcessSummary",
    wrap: true,
  },
  {
    versionKey: "additionalNotes",
    columnKey: "additional_notes",
    configKey: null,
    wrap: true,
    fixedLabel: "Ghi chú bổ sung",
  },
  {
    versionKey: "problemStatement",
    columnKey: "problem_statement",
    configKey: null,
    wrap: true,
    legacy: true,
    fixedLabel: "Bài toán (dữ liệu cũ)",
  },
];

export const SUBMISSION_CONSENT_EXPORT_SPECS: ReadonlyArray<{
  versionKey: "originalityDeclaration" | "permissionToReviewPrivateLinks";
  columnKey: string;
  configKey: keyof AuditionFormConfig;
}> = [
  { versionKey: "originalityDeclaration", columnKey: "originality_declaration", configKey: "originalityDeclaration" },
  {
    versionKey: "permissionToReviewPrivateLinks",
    columnKey: "permission_to_review_private_links",
    configKey: "originalityDeclaration",
  },
];

export const SUBMISSION_EXPORT_WRAP_COLUMN_KEYS = SUBMISSION_VERSION_TEXT_EXPORT_SPECS
  .filter((spec) => spec.wrap)
  .map((spec) => spec.columnKey);

export function exportCellText(value: unknown): string {
  return excelCellText(value);
}

export function exportConsentValue(value: boolean | null | undefined): string {
  return value ? "Có" : "Không";
}

export function submissionVersionExportFieldValues(
  version: SubmissionVersion | null,
  formConfig: AuditionFormConfig = DEFAULT_AUDITION_FORM_CONFIG,
): Record<string, string> {
  const cells: Record<string, string> = {};
  for (const spec of SUBMISSION_VERSION_TEXT_EXPORT_SPECS) {
    if (spec.legacy) {
      const legacy = version?.problemStatement?.trim();
      cells[spec.columnKey] = legacy ? exportCellText(version?.problemStatement) : "";
      continue;
    }
    const raw = version?.[spec.versionKey];
    cells[spec.columnKey] = exportCellText(raw);
  }
  for (const spec of SUBMISSION_CONSENT_EXPORT_SPECS) {
    cells[spec.columnKey] = exportConsentValue(version?.[spec.versionKey]);
  }
  Object.assign(cells, submissionVersionExternalLinksForExport(version));
  return cells;
}

export function submissionVersionExportExcelColumns(): Array<{ header: string; key: string; width: number }> {
  const textCols = SUBMISSION_VERSION_TEXT_EXPORT_SPECS.map((spec) => ({
    header: spec.columnKey,
    key: spec.columnKey,
    width: spec.wrap ? 48 : 28,
  }));
  const consentCols = SUBMISSION_CONSENT_EXPORT_SPECS.map((spec) => ({
    header: spec.columnKey,
    key: spec.columnKey,
    width: 22,
  }));
  const linkCols = SUBMISSION_EXTERNAL_LINK_EXPORT_COLUMNS.map(({ columnKey }) => ({
    header: columnKey,
    key: columnKey,
    width: 44,
  }));
  return [...textCols, ...consentCols, ...linkCols];
}

/** Full participant answers for submission-info.txt (labels match Admin detail). */
export function buildSubmissionAnswersTxt(
  version: SubmissionVersion | null,
  formConfig: AuditionFormConfig = DEFAULT_AUDITION_FORM_CONFIG,
): string {
  const view = buildSubmissionContentView(version, formConfig);
  const blocks: string[] = [];
  for (const field of view.fields) {
    blocks.push(`${field.label}:\n${field.value.trim() || "—"}`);
  }
  for (const flag of view.flags) {
    blocks.push(`${flag.label}: ${flag.value ? "Có" : "Không"}`);
  }
  return `${blocks.join("\n\n")}\n`;
}
