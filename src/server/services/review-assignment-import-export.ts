import ExcelJS from "exceljs";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { parseCompetitionSettings } from "@/config/competition-settings";
import {
  buildAuditionSubmissionCodeMap,
  excelCellText,
} from "@/server/domain/audition-submission-code";
import {
  getActiveRubric,
  reviewAssignmentHasStartedScoring,
  syncSubmissionReviewAssignments,
} from "@/server/services/review-service";
import { registrationInstitution, registrationPublicLabel } from "@/server/services/finalist-service";
import { AUDITION_REVIEW_PIPELINE } from "@/server/domain/audition-eligibility";
import { SubmissionStatus } from "@prisma/client";

const ASSIGNMENTS_SHEET = "Assignments";
const REVIEWERS_SHEET = "Reviewers";

const ASSIGNMENT_HEADERS = [
  "submission_code",
  "submission_title",
  "team_name",
  "institution",
  "submission_status",
  "summary",
  "reviewer_1",
  "reviewer_2",
] as const;

export type ReviewAssignmentImportRow = {
  rowNumber: number;
  submissionCode: string;
  reviewer1: string;
  reviewer2: string;
};

export type ReviewAssignmentImportIssue = {
  rowNumber: number;
  field?: string;
  message: string;
};

export type ReviewAssignmentImportPreview = {
  ok: boolean;
  issues: ReviewAssignmentImportIssue[];
  rows: ReviewAssignmentImportRow[];
  summary: {
    submissionCount: number;
    assignmentCreates: number;
    assignmentRemoves: number;
    unchanged: number;
    blockedSubmissions: number;
  };
};

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "_");
}

function normalizeReviewerKey(value: string): string {
  return value.trim().toLowerCase();
}

function sheetByName(workbook: ExcelJS.Workbook, name: string): ExcelJS.Worksheet | undefined {
  return workbook.worksheets.find((sheet) => sheet.name.trim().toLowerCase() === name.toLowerCase());
}

function readAssignmentsSheet(sheet: ExcelJS.Worksheet): {
  rows: Array<Record<string, string>>;
  issues: ReviewAssignmentImportIssue[];
} {
  const issues: ReviewAssignmentImportIssue[] = [];
  const headerRow = sheet.getRow(1);
  const headerIndex = new Map<string, number>();
  headerRow.eachCell((cell, col) => {
    const key = normalizeHeader(String(cell.value ?? ""));
    if (key) headerIndex.set(key, col);
  });

  for (const required of ASSIGNMENT_HEADERS) {
    if (!headerIndex.has(required)) {
      issues.push({ rowNumber: 1, field: required, message: `Thiếu cột bắt buộc: ${required}` });
    }
  }
  if (issues.length > 0) return { rows: [], issues };

  const rows: Array<Record<string, string>> = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const record: Record<string, string> = {};
    let hasValue = false;
    for (const header of ASSIGNMENT_HEADERS) {
      const col = headerIndex.get(header);
      const raw = col ? row.getCell(col).value : "";
      const text =
        raw === null || raw === undefined
          ? ""
          : typeof raw === "object" && "text" in (raw as object)
            ? String((raw as { text: string }).text)
            : String(raw);
      const trimmed = text.trim();
      record[header] = trimmed;
      if (trimmed) hasValue = true;
    }
    if (hasValue) {
      rows.push({ ...record, __rowNumber: String(rowNumber) });
    }
  });
  return { rows, issues };
}

export async function loadEligibleAuditionSubmissions(competitionId: string) {
  return prisma.submission.findMany({
    where: {
      competitionId,
      deletedAt: null,
      currentVersionId: { not: null },
      status: { in: [...AUDITION_REVIEW_PIPELINE] as SubmissionStatus[] },
      registration: { status: { notIn: ["INELIGIBLE", "WITHDRAWN"] } },
    },
    include: {
      currentVersion: true,
      registration: { include: { team: true, owner: { include: { profile: true } } } },
      reviews: {
        where: { status: { not: "DECLINED" } },
        include: {
          reviewer: { select: { email: true } },
          reviews: { select: { status: true, attemptNumber: true } },
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function loadActiveReviewerAccounts(_competitionId: string) {
  const assignments = await prisma.roleAssignment.findMany({
    where: {
      role: "REVIEWER",
      revokedAt: null,
      user: { deletedAt: null, status: { not: "DISABLED" } },
    },
    include: { user: true },
    orderBy: { createdAt: "asc" },
  });
  return assignments.map((item) => item.user);
}

export async function buildReviewAssignmentExportBuffer(competitionId: string): Promise<Buffer> {
  const [submissions, reviewers] = await Promise.all([
    loadEligibleAuditionSubmissions(competitionId),
    loadActiveReviewerAccounts(competitionId),
  ]);

  const { idToCode } = buildAuditionSubmissionCodeMap(submissions.map((s) => s.id));

  const workbook = new ExcelJS.Workbook();
  const assignmentsSheet = workbook.addWorksheet(ASSIGNMENTS_SHEET);
  assignmentsSheet.addRow([...ASSIGNMENT_HEADERS]);

  for (const submission of submissions) {
    const code = idToCode.get(submission.id) ?? "";
    const activeAssignments = [...submission.reviews].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    const assignedEmails = activeAssignments.map((a) => a.reviewer?.email ?? "");
    const summary = submission.currentVersion?.solutionSummary?.trim().slice(0, 500) ?? "";

    assignmentsSheet.addRow([
      excelCellText(code),
      excelCellText(submission.currentVersion?.submissionTitle),
      excelCellText(registrationPublicLabel(submission.registration)),
      excelCellText(registrationInstitution(submission.registration)),
      excelCellText(submission.status),
      excelCellText(summary),
      excelCellText(assignedEmails[0]),
      excelCellText(assignedEmails[1]),
    ]);
  }

  const reviewersSheet = workbook.addWorksheet(REVIEWERS_SHEET);
  reviewersSheet.addRow(["reviewer_email", "display_name", "status"]);
  for (const user of reviewers) {
    reviewersSheet.addRow([
      excelCellText(user.email),
      excelCellText(user.name),
      excelCellText(user.status),
    ]);
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function previewReviewAssignmentImport(params: {
  competitionId: string;
  fileBuffer: Buffer;
}): Promise<ReviewAssignmentImportPreview> {
  const issues: ReviewAssignmentImportIssue[] = [];
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(params.fileBuffer as unknown as ExcelJS.Buffer);

  const assignmentsSheet = sheetByName(workbook, ASSIGNMENTS_SHEET);
  if (!assignmentsSheet) {
    return {
      ok: false,
      issues: [{ rowNumber: 0, message: `Không tìm thấy sheet "${ASSIGNMENTS_SHEET}".` }],
      rows: [],
      summary: {
        submissionCount: 0,
        assignmentCreates: 0,
        assignmentRemoves: 0,
        unchanged: 0,
        blockedSubmissions: 0,
      },
    };
  }

  const { rows: rawRows, issues: headerIssues } = readAssignmentsSheet(assignmentsSheet);
  issues.push(...headerIssues);
  if (headerIssues.length > 0) {
    return {
      ok: false,
      issues,
      rows: [],
      summary: {
        submissionCount: 0,
        assignmentCreates: 0,
        assignmentRemoves: 0,
        unchanged: 0,
        blockedSubmissions: 0,
      },
    };
  }

  const [submissions, reviewers, competition] = await Promise.all([
    loadEligibleAuditionSubmissions(params.competitionId),
    loadActiveReviewerAccounts(params.competitionId),
    prisma.competition.findUniqueOrThrow({ where: { id: params.competitionId } }),
  ]);
  const settings = parseCompetitionSettings(competition.settings);
  const requiredReviewers = settings.numberOfReviewersPerSubmission;

  const { codeToSubmissionId, idToCode } = buildAuditionSubmissionCodeMap(
    submissions.map((s) => s.id),
  );

  const reviewerByEmail = new Map<string, { id: string; email: string }>();
  for (const user of reviewers) {
    reviewerByEmail.set(normalizeReviewerKey(user.email), { id: user.id, email: user.email });
  }

  const parsedRows: ReviewAssignmentImportRow[] = [];
  const seenCodes = new Set<string>();

  for (const raw of rawRows) {
    const rowNumber = Number(raw.__rowNumber);
    const submissionCode = raw.submission_code ?? "";
    const reviewer1 = raw.reviewer_1 ?? "";
    const reviewer2 = raw.reviewer_2 ?? "";

    if (!submissionCode) {
      issues.push({ rowNumber, field: "submission_code", message: "Thiếu submission_code." });
      continue;
    }
    if (seenCodes.has(submissionCode)) {
      issues.push({
        rowNumber,
        field: "submission_code",
        message: `submission_code trùng: ${submissionCode}`,
      });
      continue;
    }
    seenCodes.add(submissionCode);

    if (!reviewer1 || !reviewer2) {
      issues.push({
        rowNumber,
        message: "Mỗi bài phải có đúng 2 reviewer (reviewer_1 và reviewer_2).",
      });
    }
    if (reviewer1 && reviewer2 && normalizeReviewerKey(reviewer1) === normalizeReviewerKey(reviewer2)) {
      issues.push({ rowNumber, message: "Reviewer 1 và Reviewer 2 phải khác nhau." });
    }

    const submissionId = codeToSubmissionId.get(submissionCode);
    if (!submissionId) {
      issues.push({
        rowNumber,
        field: "submission_code",
        message: `submission_code không hợp lệ hoặc không thuộc cuộc thi: ${submissionCode}`,
      });
    }

    for (const [field, value] of [
      ["reviewer_1", reviewer1],
      ["reviewer_2", reviewer2],
    ] as const) {
      if (!value.trim()) continue;
      const account = reviewerByEmail.get(normalizeReviewerKey(value));
      if (!account) {
        issues.push({
          rowNumber,
          field,
          message: `Reviewer không tồn tại hoặc không ACTIVE/REVIEWER: ${value}`,
        });
      }
    }

    parsedRows.push({ rowNumber, submissionCode, reviewer1, reviewer2 });
  }

  const eligibleCodes = new Set(idToCode.values());
  for (const code of eligibleCodes) {
    if (!seenCodes.has(code)) {
      issues.push({
        rowNumber: 0,
        field: "submission_code",
        message: `Thiếu dòng cho bài ${code} (mỗi bài eligible phải có đúng 1 dòng).`,
      });
    }
  }

  if (parsedRows.length !== submissions.length && issues.every((i) => i.rowNumber !== 0)) {
    issues.push({
      rowNumber: 0,
      message: `Số dòng (${parsedRows.length}) không khớp số bài eligible (${submissions.length}).`,
    });
  }

  let assignmentCreates = 0;
  let assignmentRemoves = 0;
  let unchanged = 0;
  let blockedSubmissions = 0;

  if (issues.length === 0) {
    const submissionById = new Map(submissions.map((s) => [s.id, s]));

    for (const row of parsedRows) {
      const submissionId = codeToSubmissionId.get(row.submissionCode)!;
      const submission = submissionById.get(submissionId)!;
      const targetReviewerIds = [
        reviewerByEmail.get(normalizeReviewerKey(row.reviewer1))!.id,
        reviewerByEmail.get(normalizeReviewerKey(row.reviewer2))!.id,
      ];
      const targetSet = new Set(targetReviewerIds);

      const locked = submission.reviews.filter((a) => reviewAssignmentHasStartedScoring(a));
      for (const assignment of locked) {
        if (!targetSet.has(assignment.reviewerId)) {
          issues.push({
            rowNumber: row.rowNumber,
            message: `Bài ${row.submissionCode} đã có nháp/đã nộp — không đổi reviewer đã chấm.`,
          });
          blockedSubmissions += 1;
        }
      }

      const mutable = submission.reviews.filter((a) => !reviewAssignmentHasStartedScoring(a));
      const lockedIds = new Set(locked.map((a) => a.reviewerId));
      const currentMutableIds = new Set(mutable.map((a) => a.reviewerId));
      const finalIds = new Set([...lockedIds, ...targetReviewerIds]);
      if (finalIds.size !== requiredReviewers) {
        issues.push({
          rowNumber: row.rowNumber,
          message: `Bài ${row.submissionCode} phải có đúng ${requiredReviewers} reviewer sau khi giữ các phiếu đã chấm.`,
        });
      }

      let rowCreates = 0;
      let rowRemoves = 0;
      for (const id of targetReviewerIds) {
        if (!currentMutableIds.has(id) && !lockedIds.has(id)) rowCreates += 1;
      }
      for (const assignment of mutable) {
        if (!targetSet.has(assignment.reviewerId)) rowRemoves += 1;
      }
      assignmentCreates += rowCreates;
      assignmentRemoves += rowRemoves;
      if (rowCreates === 0 && rowRemoves === 0 && submission.reviews.length === requiredReviewers) {
        unchanged += 1;
      }
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    rows: parsedRows,
    summary: {
      submissionCount: submissions.length,
      assignmentCreates,
      assignmentRemoves,
      unchanged,
      blockedSubmissions,
    },
  };
}

export async function applyReviewAssignmentImport(params: {
  actorUserId: string;
  competitionId: string;
  fileBuffer: Buffer;
}) {
  const preview = await previewReviewAssignmentImport({
    competitionId: params.competitionId,
    fileBuffer: params.fileBuffer,
  });
  if (!preview.ok) {
    throw new Error(preview.issues.map((i) => `Dòng ${i.rowNumber}: ${i.message}`).join("\n"));
  }

  const rubric = await getActiveRubric(params.competitionId, "AUDITION");
  if (!rubric) throw new Error("Chưa có rubric Audition đang kích hoạt.");

  const [submissions, reviewers] = await Promise.all([
    loadEligibleAuditionSubmissions(params.competitionId),
    loadActiveReviewerAccounts(params.competitionId),
  ]);
  const { codeToSubmissionId } = buildAuditionSubmissionCodeMap(submissions.map((s) => s.id));
  const reviewerByEmail = new Map(
    reviewers.map((user) => [normalizeReviewerKey(user.email), user.id]),
  );
  const submissionById = new Map(submissions.map((s) => [s.id, s]));

  await prisma.$transaction(async (tx) => {
    for (const row of preview.rows) {
      const submissionId = codeToSubmissionId.get(row.submissionCode)!;
      const submission = submissionById.get(submissionId)!;
      const reviewerIds: [string, string] = [
        reviewerByEmail.get(normalizeReviewerKey(row.reviewer1))!,
        reviewerByEmail.get(normalizeReviewerKey(row.reviewer2))!,
      ];
      await syncSubmissionReviewAssignments(tx, {
        actorUserId: params.actorUserId,
        submission,
        reviewerIds,
        rubricId: rubric.id,
      });
    }
  });

  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: params.competitionId,
    action: "review.import_assignments",
    entityType: "Competition",
    entityId: params.competitionId,
    after: { rowCount: preview.rows.length },
  });

  return { applied: preview.rows.length };
}
