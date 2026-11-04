import type { Archiver } from "archiver";
import type { FileAsset } from "@prisma/client";
import ExcelJS from "exceljs";
import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { APP_TIMEZONE } from "@/lib/dates";
import { getObjectReadable } from "@/lib/storage";
import {
  allocateUniqueFilename,
  sanitizeDownloadFilename,
} from "@/server/domain/admin-submission-export";
import {
  assignAuditionSubmissionCodes,
  neutralAttachmentFilename,
  toAuditionSubmissionCode,
} from "@/server/domain/audition-submission-code";
import { auditionScoringClosedMessage } from "@/server/domain/audition-eligibility";
import { buildReviewerBlindZipTextFiles } from "@/server/domain/reviewer-blind-zip";
import {
  buildTotalScoreReferenceFormula,
  computeBackendTotalDisplay,
  excelColumnLetter,
  excelSafeExportText,
  isFormulaInjectionRisk,
  normalizeAuditionCodeInput,
  normalizeScoreSheetHeader,
  parseWorksheetCellText,
  REVIEWER_RUBRIC_META_SHEET,
  REVIEWER_SCORE_HEADER_CODE,
  REVIEWER_SCORE_HEADER_COMMENT,
  REVIEWER_SCORE_HEADER_STATUS,
  REVIEWER_SCORE_HEADER_TOTAL_REF,
  REVIEWER_SCORES_SHEET,
  rowHasAnyScoreOrComment,
  scoreColumnHeader,
  scoreColumnKey,
  validateImportedScoresForCriteria,
} from "@/server/domain/reviewer-scores-excel";
import {
  getActiveDraftReview,
  type ReviewCriterionRule,
} from "@/server/domain/review-scoring";
import { parseCompetitionSettings } from "@/config/competition-settings";
import {
  SUBMISSION_EXPORT_WRAP_COLUMN_KEYS,
  submissionVersionExportExcelColumns,
  submissionVersionExportFieldValues,
} from "@/lib/submission-version-export";
import { collectSubmissionVersionAssetIds } from "@/server/domain/submission-version-assets";
import {
  createZipResponseStream,
  exportFilenameStamp,
  loadFileAssetsByIds,
} from "@/server/services/admin-submission-export-service";
import { saveReviewDraft } from "@/server/services/review-service";
import { reviewStatusLabel } from "@/lib/status-labels";
import {
  resolveReviewerImportRowAction,
  reviewerImportBlockReason,
} from "@/server/domain/reviewer-import-policy";

export const MAX_REVIEWER_IMPORT_BYTES = 5 * 1024 * 1024;

const ANSWER_COLUMNS = submissionVersionExportExcelColumns();

type LoadedAssignment = Awaited<ReturnType<typeof loadReviewerAssignmentsForExport>>[number];

export async function loadReviewerAssignmentsForExport(reviewerId: string) {
  return prisma.reviewAssignment.findMany({
    where: { reviewerId, status: { not: "DECLINED" } },
    include: {
      submission: { select: { id: true, status: true, submittedAt: true } },
      submissionVersion: true,
      rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
      reviews: { include: { items: true }, orderBy: { attemptNumber: "asc" } },
      competition: true,
    },
    orderBy: { createdAt: "asc" },
  });
}

function buildReviewerAssignmentCodeMap(assignments: LoadedAssignment[]) {
  return new Map(
    assignments.map((assignment) => [
      toAuditionSubmissionCode(assignment.submission.id),
      assignment,
    ]),
  );
}

function mapCriterionRules(
  criteria: LoadedAssignment["rubric"]["criteria"],
): Array<ReviewCriterionRule & { code: string; weight: string }> {
  return criteria.map((c) => ({
    id: c.id,
    code: c.code,
    titleVi: c.titleVi,
    minScore: c.minScore.toString(),
    maxScore: c.maxScore.toString(),
    scoreStep: c.scoreStep.toString(),
    weight: c.weight.toString(),
  }));
}

function assignmentExportStatusLabel(assignment: LoadedAssignment): string {
  if (getActiveDraftReview(assignment.reviews)) {
    return "Đang có nháp";
  }
  return reviewStatusLabel(assignment.status);
}

function assertImportAllowed(assignment: LoadedAssignment): string | null {
  const settings = parseCompetitionSettings(assignment.competition.settings);
  return reviewerImportBlockReason({
    reviewEnabled: !auditionScoringClosedMessage(settings.reviewEnabled),
    assignmentStatus: assignment.status,
    hasActiveDraft: Boolean(getActiveDraftReview(assignment.reviews)),
  });
}

function draftScoreMap(
  draft: LoadedAssignment["reviews"][number] | null | undefined,
): Map<string, string> {
  const map = new Map<string, string>();
  if (!draft) return map;
  for (const item of draft.items) {
    map.set(item.criterionId, item.rawScore.toString());
  }
  return map;
}

function scoresMatchDraft(
  draft: LoadedAssignment["reviews"][number] | null | undefined,
  items: { criterionId: string; rawScore: string }[],
  overallComment: string,
): boolean {
  if (!draft) return false;
  if (draft.overallComment.trim() !== overallComment.trim()) return false;
  for (const item of items) {
    const existing = draft.items.find((entry) => entry.criterionId === item.criterionId);
    if (!existing || existing.rawScore.toString() !== item.rawScore.trim()) {
      return false;
    }
  }
  return true;
}

export async function buildReviewerSubmissionsExcelBuffer(reviewerId: string): Promise<{
  buffer: Buffer;
  filename: string;
  rowCount: number;
}> {
  const assignments = await loadReviewerAssignmentsForExport(reviewerId);
  const codes = assignAuditionSubmissionCodes(assignments.map((a) => a.submission.id));

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Submissions");
  sheet.columns = [
    { header: REVIEWER_SCORE_HEADER_CODE, key: REVIEWER_SCORE_HEADER_CODE, width: 18 },
    ...ANSWER_COLUMNS,
  ];

  for (const assignment of assignments) {
    const code = codes.get(assignment.submission.id) ?? toAuditionSubmissionCode(assignment.submission.id);
    const cells = submissionVersionExportFieldValues(assignment.submissionVersion);
    const row: Record<string, string> = {
      [REVIEWER_SCORE_HEADER_CODE]: excelSafeExportText(code),
    };
    for (const col of ANSWER_COLUMNS) {
      row[col.key] = excelSafeExportText(cells[col.key] ?? "");
    }
    sheet.addRow(row);
  }

  for (const key of SUBMISSION_EXPORT_WRAP_COLUMN_KEYS) {
    const column = sheet.getColumn(key);
    if (column) column.alignment = { wrapText: true, vertical: "top" };
  }

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return {
    buffer,
    filename: `reviewer-ho-so-audition-${exportFilenameStamp()}.xlsx`,
    rowCount: assignments.length,
  };
}

type ReviewerZipBundle = {
  folderName: string;
  infoTxt: string;
  linksTxt: string;
  files: Array<{ asset: FileAsset; entryFilename: string }>;
};

async function buildReviewerZipBundle(assignment: LoadedAssignment): Promise<ReviewerZipBundle> {
  const code = toAuditionSubmissionCode(assignment.submission.id);
  const submittedAt = assignment.submission.submittedAt
    ? formatInTimeZone(assignment.submission.submittedAt, APP_TIMEZONE, "yyyy-MM-dd HH:mm:ss")
    : "";
  const textFiles = buildReviewerBlindZipTextFiles({
    auditionCode: code,
    submissionStatus: assignment.submission.status,
    submittedAt,
    version: assignment.submissionVersion,
  });

  const assetIds = collectSubmissionVersionAssetIds(assignment.submissionVersion);
  const assetMap = await loadFileAssetsByIds(assetIds);
  const used = new Set<string>();
  const files: ReviewerZipBundle["files"] = [];
  let index = 0;
  for (const assetId of assetIds) {
    const asset = assetMap.get(assetId);
    if (!asset) continue;
    const neutral = neutralAttachmentFilename(code, index, asset.originalFilename);
    index += 1;
    const entryFilename = allocateUniqueFilename(used, sanitizeDownloadFilename(neutral));
    files.push({ asset, entryFilename });
  }

  return {
    folderName: textFiles.folderName,
    infoTxt: textFiles.infoTxt,
    linksTxt: textFiles.linksTxt,
    files,
  };
}

async function appendReviewerBundleToArchive(
  archive: Archiver,
  bundle: ReviewerZipBundle,
  missing: string[],
) {
  archive.append(Buffer.from(bundle.infoTxt, "utf8"), {
    name: `${bundle.folderName}/submission-info.txt`,
  });
  archive.append(Buffer.from(bundle.linksTxt, "utf8"), {
    name: `${bundle.folderName}/links.txt`,
  });

  for (const file of bundle.files) {
    const entryPath = `${bundle.folderName}/${file.entryFilename}`;
    try {
      const nodeStream = await getObjectReadable(file.asset.objectKey);
      archive.append(nodeStream, { name: entryPath });
    } catch {
      missing.push(file.entryFilename);
      archive.append(`Không tải được tệp từ kho lưu trữ.\n`, {
        name: `${entryPath}.missing.txt`,
      });
    }
  }
}

export async function streamReviewerSubmissionsZip(reviewerId: string) {
  const assignments = await loadReviewerAssignmentsForExport(reviewerId);
  const bundles = await Promise.all(assignments.map((a) => buildReviewerZipBundle(a)));
  const missing: string[] = [];

  const stream = createZipResponseStream(async (archive) => {
    for (const bundle of bundles) {
      await appendReviewerBundleToArchive(archive, bundle, missing);
    }
  });

  return {
    stream,
    filename: `reviewer-ho-so-audition-${exportFilenameStamp()}.zip`,
    submissionCount: assignments.length,
  };
}

function applyWrapToScoreColumns(sheet: ExcelJS.Worksheet) {
  const commentCol = sheet.getColumn(REVIEWER_SCORE_HEADER_COMMENT);
  if (commentCol) commentCol.alignment = { wrapText: true, vertical: "top" };
}

export async function buildReviewerScoresExcelBuffer(reviewerId: string): Promise<{
  buffer: Buffer;
  filename: string;
  rowCount: number;
}> {
  const assignments = await loadReviewerAssignmentsForExport(reviewerId);
  if (assignments.length === 0) {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet(REVIEWER_SCORES_SHEET);
    const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
    return { buffer, filename: `reviewer-phieu-cham-${exportFilenameStamp()}.xlsx`, rowCount: 0 };
  }

  const rubric = assignments[0].rubric;
  const criteria = mapCriterionRules(rubric.criteria);

  const workbook = new ExcelJS.Workbook();
  const meta = workbook.addWorksheet(REVIEWER_RUBRIC_META_SHEET);
  meta.state = "veryHidden";
  meta.addRow(["criterion_id", "code", "title_vi", "min_score", "max_score", "score_step", "weight"]);
  for (const c of criteria) {
    meta.addRow([c.id, c.code, c.titleVi, c.minScore, c.maxScore, c.scoreStep, c.weight]);
  }

  const sheet = workbook.addWorksheet(REVIEWER_SCORES_SHEET);
  const headers: Array<{ header: string; key: string; width: number }> = [
    { header: REVIEWER_SCORE_HEADER_CODE, key: REVIEWER_SCORE_HEADER_CODE, width: 18 },
    ...criteria.map((c) => ({
      header: scoreColumnHeader(c.titleVi, c.weight),
      key: scoreColumnKey(c.code),
      width: 22,
    })),
    { header: REVIEWER_SCORE_HEADER_TOTAL_REF, key: REVIEWER_SCORE_HEADER_TOTAL_REF, width: 16 },
    { header: REVIEWER_SCORE_HEADER_COMMENT, key: REVIEWER_SCORE_HEADER_COMMENT, width: 48 },
    { header: REVIEWER_SCORE_HEADER_STATUS, key: REVIEWER_SCORE_HEADER_STATUS, width: 18 },
  ];
  sheet.columns = headers;

  const scoreColStart = 2;
  const scoreColIndexes = criteria.map((_, i) => scoreColStart + i);
  const totalColIndex = scoreColStart + criteria.length;

  let rowNumber = 1;
  for (const assignment of assignments) {
    rowNumber += 1;
    const code = toAuditionSubmissionCode(assignment.submission.id);
    const draft = getActiveDraftReview(assignment.reviews);
    const draftScores = draftScoreMap(draft);
    const row: Record<string, string | { formula: string }> = {
      [REVIEWER_SCORE_HEADER_CODE]: excelSafeExportText(code),
      [REVIEWER_SCORE_HEADER_COMMENT]: excelSafeExportText(draft?.overallComment ?? ""),
      [REVIEWER_SCORE_HEADER_STATUS]: excelSafeExportText(assignmentExportStatusLabel(assignment)),
    };
    for (const c of criteria) {
      row[scoreColumnKey(c.code)] = excelSafeExportText(draftScores.get(c.id) ?? "");
    }
    row[REVIEWER_SCORE_HEADER_TOTAL_REF] = {
      formula: buildTotalScoreReferenceFormula({
        rowNumber,
        criteria,
        scoreColumnIndexes: scoreColIndexes,
      }),
    };
    sheet.addRow(row);
  }

  for (let i = 0; i < criteria.length; i += 1) {
    const c = criteria[i];
    const colLetter = excelColumnLetter(scoreColIndexes[i]);
    for (let r = 2; r <= 500; r += 1) {
      sheet.getCell(`${colLetter}${r}`).dataValidation = {
        type: "decimal",
        operator: "between",
        formulae: [Number(c.minScore), Number(c.maxScore)],
        allowBlank: true,
        showErrorMessage: true,
        errorTitle: "Điểm không hợp lệ",
        error: `Nhập từ ${c.minScore} đến ${c.maxScore}, bước ${c.scoreStep}.`,
      };
    }
  }

  const totalColLetter = excelColumnLetter(totalColIndex);
  for (let r = 2; r <= rowNumber; r += 1) {
    const cell = sheet.getCell(`${totalColLetter}${r}`);
    cell.protection = { locked: true };
  }

  applyWrapToScoreColumns(sheet);

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return {
    buffer,
    filename: `reviewer-phieu-cham-${exportFilenameStamp()}.xlsx`,
    rowCount: assignments.length,
  };
}

export type ReviewerScoreImportRowPreview = {
  rowNumber: number;
  submissionCode: string;
  scores: Array<{ code: string; rawScore: string }>;
  totalNormalized: string;
  comment: string;
  valid: boolean;
  errors: string[];
  action: "skip" | "create" | "update" | "unchanged" | "error";
};

export type ReviewerScoreImportPreview = {
  ok: boolean;
  issues: Array<{ rowNumber: number; message: string }>;
  rows: ReviewerScoreImportRowPreview[];
  summary: {
    validRows: number;
    errorRows: number;
    create: number;
    update: number;
    unchanged: number;
    skip: number;
  };
};

type ParsedScoreRow = {
  rowNumber: number;
  submissionCode: string;
  scoresByCode: Map<string, string>;
  comment: string;
};

function sheetByName(workbook: ExcelJS.Workbook, name: string): ExcelJS.Worksheet | undefined {
  return workbook.worksheets.find((s) => s.name.trim().toLowerCase() === name.toLowerCase());
}

function readReviewerScoresSheet(
  sheet: ExcelJS.Worksheet,
  criteria: Array<ReviewCriterionRule & { code: string; weight: string }>,
): {
  rows: ParsedScoreRow[];
  issues: Array<{ rowNumber: number; message: string }>;
} {
  const issues: Array<{ rowNumber: number; message: string }> = [];
  const headerRow = sheet.getRow(1);
  let codeCol: number | undefined;
  let commentCol: number | undefined;
  const scoreColByCode = new Map<string, number>();

  headerRow.eachCell((cell, col) => {
    const rawHeader = parseWorksheetCellText(cell.value);
    const normalized = normalizeScoreSheetHeader(rawHeader);
    if (!normalized) return;

    if (normalized === REVIEWER_SCORE_HEADER_CODE) {
      codeCol = col;
      return;
    }
    if (normalized === REVIEWER_SCORE_HEADER_COMMENT) {
      commentCol = col;
      return;
    }
    if (
      normalized === REVIEWER_SCORE_HEADER_TOTAL_REF ||
      normalized === REVIEWER_SCORE_HEADER_STATUS
    ) {
      return;
    }

    for (const c of criteria) {
      if (normalized === normalizeScoreSheetHeader(scoreColumnKey(c.code))) {
        scoreColByCode.set(c.code, col);
        return;
      }
      if (normalized === normalizeScoreSheetHeader(scoreColumnHeader(c.titleVi, c.weight))) {
        scoreColByCode.set(c.code, col);
        return;
      }
    }
  });

  if (!codeCol) {
    issues.push({ rowNumber: 1, message: `Thiếu cột ${REVIEWER_SCORE_HEADER_CODE}.` });
    return { rows: [], issues };
  }

  for (const c of criteria) {
    if (!scoreColByCode.has(c.code)) {
      issues.push({ rowNumber: 1, message: `Thiếu cột điểm cho tiêu chí ${c.code}.` });
    }
  }

  const rows: ParsedScoreRow[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const submissionCode = normalizeAuditionCodeInput(
      parseWorksheetCellText(row.getCell(codeCol!).value),
    );
    const comment = commentCol ? parseWorksheetCellText(row.getCell(commentCol).value) : "";

    const scoresByCode = new Map<string, string>();
    for (const c of criteria) {
      const col = scoreColByCode.get(c.code);
      if (!col) continue;
      const text = parseWorksheetCellText(row.getCell(col).value);
      if (text) scoresByCode.set(c.code, text);
    }

    const hasData = submissionCode.length > 0 || comment.length > 0 || scoresByCode.size > 0;
    if (!hasData) return;

    rows.push({ rowNumber, submissionCode, scoresByCode, comment });
  });

  return { rows, issues };
}

export async function previewReviewerScoresImport(params: {
  reviewerId: string;
  fileBuffer: Buffer;
}): Promise<ReviewerScoreImportPreview> {
  if (params.fileBuffer.length > MAX_REVIEWER_IMPORT_BYTES) {
    return {
      ok: false,
      issues: [{ rowNumber: 0, message: "File quá lớn (tối đa 5MB)." }],
      rows: [],
      summary: { validRows: 0, errorRows: 0, create: 0, update: 0, unchanged: 0, skip: 0 },
    };
  }

  const assignments = await loadReviewerAssignmentsForExport(params.reviewerId);
  const codeToAssignment = buildReviewerAssignmentCodeMap(assignments);

  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(params.fileBuffer as unknown as ExcelJS.Buffer);
  } catch {
    return {
      ok: false,
      issues: [{ rowNumber: 0, message: "Không đọc được file Excel (.xlsx)." }],
      rows: [],
      summary: { validRows: 0, errorRows: 0, create: 0, update: 0, unchanged: 0, skip: 0 },
    };
  }

  const sheet = sheetByName(workbook, REVIEWER_SCORES_SHEET) ?? workbook.worksheets[0];
  if (!sheet) {
    return {
      ok: false,
      issues: [{ rowNumber: 0, message: "File không có sheet điểm." }],
      rows: [],
      summary: { validRows: 0, errorRows: 0, create: 0, update: 0, unchanged: 0, skip: 0 },
    };
  }

  const rubricCriteria = assignments[0]?.rubric.criteria ?? [];
  const criteria = mapCriterionRules(rubricCriteria);
  const { rows: parsedRows, issues: parseIssues } = readReviewerScoresSheet(sheet, criteria);

  const seenCodes = new Set<string>();
  const previewRows: ReviewerScoreImportRowPreview[] = [];
  const issues = [...parseIssues];

  for (const parsed of parsedRows) {
    const errors: string[] = [];
    if (!parsed.submissionCode) {
      errors.push("Thiếu mã AUD.");
    } else if (seenCodes.has(parsed.submissionCode)) {
      errors.push("Mã AUD trùng trong file.");
    } else {
      seenCodes.add(parsed.submissionCode);
    }

    const assignment = parsed.submissionCode
      ? codeToAssignment.get(parsed.submissionCode)
      : undefined;
    const displaySubmissionCode =
      assignment
        ? toAuditionSubmissionCode(assignment.submission.id)
        : parsed.submissionCode;
    if (parsed.submissionCode && !assignment) {
      errors.push("Mã AUD không thuộc phân công của bạn.");
    }

    if (isFormulaInjectionRisk(parsed.comment)) {
      errors.push("Nhận xét không được bắt đầu bằng = + - @.");
    }

    const scoreValues = criteria.map((c) => parsed.scoresByCode.get(c.code) ?? "");
    const hasPartial =
      scoreValues.some((v) => v.trim()) && scoreValues.some((v) => !v.trim());
    if (hasPartial) {
      errors.push("Cần nhập đủ điểm cho tất cả tiêu chí hoặc để trống cả dòng.");
    }

    const allEmpty = !rowHasAnyScoreOrComment(scoreValues, parsed.comment);
    if (!allEmpty && assignment && errors.length === 0) {
      const importBlock = assertImportAllowed(assignment);
      if (importBlock) {
        errors.push(importBlock);
      }
    }

    let items: { criterionId: string; rawScore: string }[] = [];
    if (!allEmpty && assignment && errors.length === 0) {
      const scoresByCriterionId = new Map<string, string>();
      for (const c of criteria) {
        scoresByCriterionId.set(c.id, parsed.scoresByCode.get(c.code) ?? "");
      }
      const validationError = validateImportedScoresForCriteria(scoresByCriterionId, criteria);
      if (validationError) {
        errors.push(validationError);
      } else {
        items = criteria.map((c) => ({
          criterionId: c.id,
          rawScore: (parsed.scoresByCode.get(c.code) ?? "").trim(),
        }));
      }
    }

    const totalNormalized =
      items.length > 0 ? computeBackendTotalDisplay(items, criteria) : "";

    const draft = assignment ? getActiveDraftReview(assignment.reviews) : undefined;
    const action = resolveReviewerImportRowAction({
      errors,
      allEmpty,
      hasAssignment: Boolean(assignment),
      matchesDraft: Boolean(
        assignment && draft && scoresMatchDraft(draft, items, parsed.comment),
      ),
      hasDraft: Boolean(draft),
    });

    previewRows.push({
      rowNumber: parsed.rowNumber,
      submissionCode: displaySubmissionCode,
      scores: criteria.map((c) => ({
        code: c.code,
        rawScore: parsed.scoresByCode.get(c.code) ?? "",
      })),
      totalNormalized,
      comment: parsed.comment,
      valid: errors.length === 0 && (action === "create" || action === "update" || action === "unchanged" || action === "skip"),
      errors,
      action,
    });
  }

  const summary = {
    validRows: previewRows.filter((r) => r.valid && (r.action === "create" || r.action === "update")).length,
    errorRows: previewRows.filter((r) => r.action === "error").length,
    create: previewRows.filter((r) => r.action === "create").length,
    update: previewRows.filter((r) => r.action === "update").length,
    unchanged: previewRows.filter((r) => r.action === "unchanged").length,
    skip: previewRows.filter((r) => r.action === "skip").length,
  };

  const ok = issues.length === 0 && summary.errorRows === 0;
  return { ok, issues, rows: previewRows, summary };
}

export async function applyReviewerScoresImport(params: {
  reviewerId: string;
  actorUserId: string;
  fileBuffer: Buffer;
}): Promise<{
  applied: number;
  unchanged: number;
  skipped: number;
  errors: number;
}> {
  const preview = await previewReviewerScoresImport({
    reviewerId: params.reviewerId,
    fileBuffer: params.fileBuffer,
  });

  const blockingIssues = preview.issues.filter((issue) => issue.rowNumber <= 1);
  if (blockingIssues.length > 0) {
    throw new Error(blockingIssues[0]?.message ?? "File không hợp lệ.");
  }

  const assignments = await loadReviewerAssignmentsForExport(params.reviewerId);
  const codeToAssignment = buildReviewerAssignmentCodeMap(assignments);
  const criteriaByAssignment = new Map(
    assignments.map((a) => [a.id, mapCriterionRules(a.rubric.criteria)]),
  );

  let applied = 0;
  let unchanged = 0;
  let skipped = 0;
  let errors = 0;

  for (const row of preview.rows) {
    if (row.action === "skip") {
      skipped += 1;
      continue;
    }
    if (row.action === "unchanged") {
      unchanged += 1;
      continue;
    }
    if (row.action === "error" || !row.valid) {
      errors += 1;
      continue;
    }
    if (row.action !== "create" && row.action !== "update") {
      continue;
    }

    const assignment = codeToAssignment.get(row.submissionCode);
    if (!assignment) {
      errors += 1;
      continue;
    }

    const criteria = criteriaByAssignment.get(assignment.id) ?? [];
    const items = criteria.map((c) => {
      const entry = row.scores.find((s) => s.code === c.code);
      return { criterionId: c.id, rawScore: entry?.rawScore?.trim() ?? "" };
    });

    try {
      await saveReviewDraft({
        reviewerId: params.reviewerId,
        assignmentId: assignment.id,
        overallComment: row.comment,
        items,
      });
      applied += 1;
    } catch {
      errors += 1;
    }
  }

  const competitionId = assignments[0]?.competitionId;
  if (competitionId) {
    await writeAuditLog({
      actorUserId: params.actorUserId,
      competitionId,
      action: "reviewer.import_scores_draft",
      entityType: "User",
      entityId: params.reviewerId,
      after: {
        applied,
        unchanged,
        skipped,
        errors,
        rowCount: preview.rows.length,
      },
    });
  }

  return { applied, unchanged, skipped, errors };
}
