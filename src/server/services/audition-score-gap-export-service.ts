import ExcelJS from "exceljs";
import { prisma } from "@/lib/db/prisma";
import { rankSubmissions } from "@/server/services/review-service";
import {
  auditionGapShareRowsToMatrix,
  buildAuditionScoreGapShareRows,
  isAuditionGapShareCandidate,
  reviewerDisplayName,
  type AuditionGapReviewerSlot,
  type AuditionScoreGapShareRow,
} from "@/server/domain/audition-score-gap-share";
import { resolveGoogleSheetsConfig, spreadsheetEditUrlForId } from "@/server/integrations/google-sheets/config";
import {
  fetchGoogleSheetsAccessToken,
  syncAuditionGapSpreadsheetTabData,
} from "@/server/integrations/google-sheets/client";
import { AUDITION_GAP_SHEET_COLUMN_COUNT } from "@/server/integrations/google-sheets/gap-sheet-layout";
import { getProductionCompetition } from "@/server/services/competition-service";

async function loadReviewerPairsBySubmission(
  competitionId: string,
  submissionIds: string[],
): Promise<Map<string, [AuditionGapReviewerSlot, AuditionGapReviewerSlot]>> {
  if (submissionIds.length === 0) return new Map();

  const assignments = await prisma.reviewAssignment.findMany({
    where: {
      competitionId,
      submissionId: { in: submissionIds },
      status: { not: "DECLINED" },
    },
    include: { reviewer: { select: { name: true, email: true } } },
    orderBy: [{ submissionId: "asc" }, { createdAt: "asc" }],
  });

  const map = new Map<string, [AuditionGapReviewerSlot, AuditionGapReviewerSlot]>();
  for (const assignment of assignments) {
    const slot: AuditionGapReviewerSlot = {
      fullName: reviewerDisplayName(assignment.reviewer),
      email: assignment.reviewer.email,
    };
    const existing = map.get(assignment.submissionId);
    if (!existing) {
      map.set(assignment.submissionId, [slot, { fullName: "—", email: "—" }]);
      continue;
    }
    existing[1] = slot;
  }

  for (const submissionId of submissionIds) {
    const pair = map.get(submissionId);
    if (!pair || pair[1].email === "—") {
      throw new Error(`Bài ${submissionId} chưa có đúng 2 reviewer được gán.`);
    }
  }

  return map;
}

export async function loadAuditionScoreGapShareRows(competitionId: string, updatedAt = new Date()) {
  const ranking = await rankSubmissions(competitionId);
  const candidates = ranking.filter(isAuditionGapShareCandidate);
  const reviewerBySubmission = await loadReviewerPairsBySubmission(
    competitionId,
    candidates.map((row) => row.submissionId),
  );
  return buildAuditionScoreGapShareRows(ranking, reviewerBySubmission, updatedAt);
}

export async function buildAuditionScoreGapExcelBuffer(rows: AuditionScoreGapShareRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Chenh lech >= 3");
  const matrix = auditionGapShareRowsToMatrix(rows);
  for (const line of matrix) {
    sheet.addRow(line);
  }
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: "A1", to: `I${Math.max(1, matrix.length)}` };
  sheet.columns = [
    { width: 6 },
    { width: 14 },
    { width: 24 },
    { width: 28 },
    { width: 24 },
    { width: 28 },
    { width: 28 },
    { width: 56 },
    { width: 22 },
  ];
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function syncAuditionScoreGapToGoogleSheets(params: {
  competitionId: string;
  updatedAt?: Date;
}) {
  const resolved = resolveGoogleSheetsConfig();
  if (!resolved.ok) {
    return { ok: false as const, missing: resolved.missing };
  }
  const config = resolved.config;
  const updatedAt = params.updatedAt ?? new Date();
  const rows = await loadAuditionScoreGapShareRows(params.competitionId, updatedAt);
  const values = auditionGapShareRowsToMatrix(rows);
  const accessToken = await fetchGoogleSheetsAccessToken(config);
  const update = await syncAuditionGapSpreadsheetTabData({
    accessToken,
    spreadsheetId: config.spreadsheetId,
    sheetName: config.sheetName,
    values,
    columnCount: AUDITION_GAP_SHEET_COLUMN_COUNT,
  });

  return {
    ok: true as const,
    rowCount: rows.length,
    spreadsheetId: config.spreadsheetId,
    spreadsheetUrl: spreadsheetEditUrlForId(config.spreadsheetId),
    sheetName: config.sheetName,
    updatedAtLabel: updatedAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }),
    updatedRange: update.updatedRange ?? null,
    clearedBelowRow: update.clearedBelowRow,
  };
}

export async function runProductionAuditionGapSheetsSync() {
  const competition = await getProductionCompetition();
  if (!competition) throw new Error("Chưa có cuộc thi production.");
  const result = await syncAuditionScoreGapToGoogleSheets({ competitionId: competition.id });
  if (!result.ok) {
    throw new Error(`Thiếu cấu hình: ${result.missing.join(", ")}`);
  }
  return result;
}
