import ExcelJS from "exceljs";
import { prisma } from "@/lib/db/prisma";
import { AUDITION_REVIEW_PIPELINE } from "@/server/domain/audition-eligibility";
import {
  AUDITION_OFFICIAL_EXPORT_REVIEWER_SHEET_HEADERS,
  AUDITION_OFFICIAL_EXPORT_SUMMARY_HEADERS,
  AUDITION_OFFICIAL_EXPORT_SUMMARY_SHEET,
  AUDITION_OFFICIAL_REVIEWER_MAP_SHEET,
  formatOfficialReviewComments,
  reviewerEmailToExcelSheetName,
  type OfficialExportFingerprintRow,
} from "@/server/domain/audition-official-scores";
import { buildAuditionRankingTeamSnapshot } from "@/server/domain/audition-ranking-team-snapshot";
import { toAuditionSubmissionCode, excelCellText } from "@/server/domain/audition-submission-code";
import { getActiveDraftReview, getLatestSubmittedReview } from "@/server/domain/review-scoring";
import { formatScoreDisplay } from "@/server/domain/scoring";
import { SubmissionStatus } from "@prisma/client";
import { isAuditionAssignmentEligible } from "@/server/domain/audition-eligibility";

export type AuditionOfficialExportRow = {
  submissionId: string;
  audCode: string;
  submissionTitle: string;
  teamName: string;
  schoolName: string;
  reviewers: Array<{
    assignmentId: string;
    email: string;
    name: string;
    score: string;
    scoreRaw: string;
    attemptNumber: number;
    comments: string;
  }>;
};

export type AuditionOfficialExportGate = {
  ready: boolean;
  eligibleCount: number;
  completeCount: number;
  incomplete: Array<{ audCode: string; submissionTitle: string; teamName: string; reason: string }>;
};

function isAssignmentOfficiallySubmitted(assignment: {
  status: string;
  reviews: Array<{ status: "DRAFT" | "SUBMITTED"; attemptNumber: number }>;
  submittedAttemptCount: number;
}): boolean {
  if (assignment.status !== "SUBMITTED") return false;
  if (getActiveDraftReview(assignment.reviews)) return false;
  return Boolean(getLatestSubmittedReview(assignment.reviews));
}

export async function assessAuditionOfficialExportGate(competitionId: string): Promise<AuditionOfficialExportGate> {
  const rows = await loadAuditionOfficialExportRows(competitionId, { allowIncomplete: true });
  const incomplete = rows
    .filter((row) => row.reviewers.length < 2 || row.reviewers.some((r) => !r.score))
    .map((row) => ({
      audCode: row.audCode,
      submissionTitle: row.submissionTitle,
      teamName: row.teamName,
      reason:
        row.reviewers.length < 2
          ? "Chưa đủ 2 reviewer."
          : "Còn phiếu chưa SUBMITTED hoặc đang nháp sau reopen.",
    }));
  const completeCount = rows.length - incomplete.length;
  return {
    ready: incomplete.length === 0 && rows.length > 0,
    eligibleCount: rows.length,
    completeCount,
    incomplete,
  };
}

export async function loadAuditionOfficialExportRows(
  competitionId: string,
  options?: { allowIncomplete?: boolean },
): Promise<AuditionOfficialExportRow[]> {
  const submissions = await prisma.submission.findMany({
    where: {
      competitionId,
      deletedAt: null,
      currentVersionId: { not: null },
      status: { in: [...AUDITION_REVIEW_PIPELINE] as SubmissionStatus[] },
      registration: { status: { notIn: ["INELIGIBLE", "WITHDRAWN"] } },
    },
    include: {
      currentVersion: { select: { submissionTitle: true } },
      registration: {
        include: {
          team: {
            include: {
              members: {
                include: {
                  user: {
                    include: {
                      profile: { include: { institutionRef: true } },
                    },
                  },
                },
                orderBy: { createdAt: "asc" },
              },
            },
          },
          owner: { include: { profile: { include: { institutionRef: true } } } },
        },
      },
      reviews: {
        where: { status: { not: "DECLINED" } },
        include: {
          reviewer: { select: { email: true, name: true } },
          rubric: { include: { criteria: { orderBy: { displayOrder: "asc" } } } },
          reviews: {
            include: { items: { include: { criterion: { select: { titleVi: true } } } } },
            orderBy: { attemptNumber: "asc" },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
    orderBy: { id: "asc" },
  });

  const rows: AuditionOfficialExportRow[] = [];
  for (const submission of submissions) {
    if (
      !isAuditionAssignmentEligible({
        status: submission.status,
        deletedAt: submission.deletedAt,
        currentVersionId: submission.currentVersionId,
        registrationStatus: submission.registration.status,
      })
    ) {
      continue;
    }
    const assignments = submission.reviews.slice(0, 2);
    const reviewers = assignments.map((assignment) => {
      const latest = getLatestSubmittedReview(assignment.reviews);
      const ok = isAssignmentOfficiallySubmitted(assignment);
      return {
        assignmentId: assignment.id,
        email: assignment.reviewer.email,
        name: assignment.reviewer.name?.trim() || assignment.reviewer.email,
        score: ok && latest ? formatScoreDisplay(latest.totalNormalized.toString()) : "",
        scoreRaw: ok && latest ? latest.totalNormalized.toString() : "",
        attemptNumber: latest?.attemptNumber ?? 0,
        comments: ok && latest ? formatOfficialReviewComments(latest) : "",
      };
    });
    if (!options?.allowIncomplete && (reviewers.length < 2 || reviewers.some((r) => !r.score))) {
      continue;
    }
    const teamSnapshot = buildAuditionRankingTeamSnapshot(submission.registration, {
      status: submission.status,
      currentVersion: submission.currentVersion
        ? { submissionTitle: submission.currentVersion.submissionTitle ?? "" }
        : null,
    });
    rows.push({
      submissionId: submission.id,
      audCode: toAuditionSubmissionCode(submission.id),
      submissionTitle: submission.currentVersion?.submissionTitle?.trim() || submission.registration.code,
      teamName: submission.registration.team?.teamName?.trim() || submission.registration.code,
      schoolName: teamSnapshot.institution,
      reviewers,
    });
  }
  return rows;
}

export function officialExportFingerprintRows(rows: AuditionOfficialExportRow[]): OfficialExportFingerprintRow[] {
  return rows.map((row) => ({
    submissionId: row.submissionId,
    audCode: row.audCode,
    assignments: row.reviewers.map((reviewer) => ({
      assignmentId: reviewer.assignmentId,
      reviewerEmail: reviewer.email,
      attemptNumber: reviewer.attemptNumber,
      totalNormalized: reviewer.scoreRaw,
    })),
  }));
}

function styleSheetHeader(sheet: ExcelJS.Worksheet, columnCount: number) {
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  const lastCol = sheet.getColumn(columnCount).letter;
  const lastRow = Math.max(1, sheet.rowCount);
  sheet.autoFilter = { from: "A1", to: `${lastCol}${lastRow}` };
}

export async function buildAuditionOfficialScoresExcelBuffer(rows: AuditionOfficialExportRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const summary = workbook.addWorksheet(AUDITION_OFFICIAL_EXPORT_SUMMARY_SHEET);
  summary.addRow([...AUDITION_OFFICIAL_EXPORT_SUMMARY_HEADERS]);
  for (const row of rows) {
    const r1 = row.reviewers[0];
    const r2 = row.reviewers[1];
    summary.addRow([
      excelCellText(row.audCode),
      excelCellText(row.submissionTitle),
      excelCellText(row.teamName),
      excelCellText(row.schoolName),
      excelCellText(r1?.email ?? ""),
      excelCellText(r1?.score ?? ""),
      excelCellText(r1?.comments ?? ""),
      excelCellText(r2?.email ?? ""),
      excelCellText(r2?.score ?? ""),
      excelCellText(r2?.comments ?? ""),
    ]);
  }
  styleSheetHeader(summary, AUDITION_OFFICIAL_EXPORT_SUMMARY_HEADERS.length);
  summary.columns = [
    { width: 14 },
    { width: 32 },
    { width: 28 },
    { width: 36 },
    { width: 28 },
    { width: 12 },
    { width: 48 },
    { width: 28 },
    { width: 12 },
    { width: 48 },
  ];

  const byReviewer = new Map<string, AuditionOfficialExportRow[]>();
  for (const row of rows) {
    for (const reviewer of row.reviewers) {
      const list = byReviewer.get(reviewer.email) ?? [];
      list.push(row);
      byReviewer.set(reviewer.email, list);
    }
  }

  const taken = new Set<string>([AUDITION_OFFICIAL_EXPORT_SUMMARY_SHEET, AUDITION_OFFICIAL_REVIEWER_MAP_SHEET]);
  const mapSheet = workbook.addWorksheet(AUDITION_OFFICIAL_REVIEWER_MAP_SHEET);
  mapSheet.addRow(["rv_email", "sheet_name"]);
  for (const [email, reviewerRows] of [...byReviewer.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const sheetName = reviewerEmailToExcelSheetName(email, taken);
    mapSheet.addRow([email, sheetName]);
    const sheet = workbook.addWorksheet(sheetName);
    sheet.addRow([...AUDITION_OFFICIAL_EXPORT_REVIEWER_SHEET_HEADERS]);
    for (const row of reviewerRows) {
      const slot = row.reviewers.find((r) => r.email === email);
      sheet.addRow([
        excelCellText(row.audCode),
        excelCellText(row.submissionTitle),
        excelCellText(row.teamName),
        excelCellText(row.schoolName),
        excelCellText(email),
        excelCellText(slot?.score ?? ""),
        excelCellText(slot?.comments ?? ""),
      ]);
    }
    styleSheetHeader(sheet, AUDITION_OFFICIAL_EXPORT_REVIEWER_SHEET_HEADERS.length);
    sheet.columns = [
      { width: 14 },
      { width: 32 },
      { width: 28 },
      { width: 36 },
      { width: 28 },
      { width: 12 },
      { width: 48 },
    ];
  }
  styleSheetHeader(mapSheet, 2);
  mapSheet.columns = [{ width: 32 }, { width: 24 }];

  return Buffer.from(await workbook.xlsx.writeBuffer());
}
