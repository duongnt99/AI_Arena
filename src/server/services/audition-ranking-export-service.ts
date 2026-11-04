import ExcelJS from "exceljs";
import { prisma } from "@/lib/db/prisma";
import {
  auditionReviewScreeningLabel,
  finalistSelectionStatusLabel,
  filterAuditionRankingRows,
  type AuditionRankingListFilters,
} from "@/lib/audition-ranking-filters";
import {
  AUDITION_RANKING_EXPORT_COLUMN_COUNT,
  AUDITION_RANKING_EXPORT_HEADERS,
  formatRankingExportMemberEmails,
  formatRankingExportMemberNames,
  isExportableHttpUrl,
  rankingExportMemberLineCount,
  submissionVersionLinksForRankingExport,
  type AuditionRankingExportLinks,
} from "@/server/domain/audition-ranking-export";
import { formatAuditionScorePair } from "@/server/domain/scoring";
import { excelSafeExportText } from "@/server/domain/reviewer-scores-excel";
import {
  loadAuditionRankingAdminRows,
  type AuditionRankingAdminRow,
} from "@/server/services/audition-admin-insights-service";

export type AuditionRankingExcelRow = {
  ranking: AuditionRankingAdminRow;
  links: AuditionRankingExportLinks;
};

export async function loadFilteredAuditionRankingAdminRows(
  competitionId: string,
  filters: AuditionRankingListFilters,
): Promise<AuditionRankingAdminRow[]> {
  const rows = await loadAuditionRankingAdminRows(competitionId);
  return filterAuditionRankingRows(rows, filters);
}

export async function loadAuditionRankingExcelRows(
  competitionId: string,
  filters: AuditionRankingListFilters,
): Promise<AuditionRankingExcelRow[]> {
  const rows = await loadFilteredAuditionRankingAdminRows(competitionId, filters);
  if (rows.length === 0) return [];

  const submissionIds = rows.map((row) => row.submissionId);
  const submissions = await prisma.submission.findMany({
    where: { id: { in: submissionIds }, deletedAt: null },
    select: {
      id: true,
      currentVersion: {
        select: {
          introVideoUrl: true,
          deployedDemoUrl: true,
          geminiConversationShareUrl: true,
        },
      },
    },
  });
  const linksBySubmissionId = new Map(
    submissions.map((submission) => [
      submission.id,
      submissionVersionLinksForRankingExport(submission.currentVersion),
    ]),
  );

  return rows.map((ranking) => ({
    ranking,
    links: linksBySubmissionId.get(ranking.submissionId) ?? submissionVersionLinksForRankingExport(null),
  }));
}

function setTextCell(cell: ExcelJS.Cell, value: string, wrap = false) {
  cell.value = excelSafeExportText(value);
  if (wrap) {
    cell.alignment = { wrapText: true, vertical: "top" };
  }
}

function setUrlCell(cell: ExcelJS.Cell, value: string) {
  const safe = excelSafeExportText(value);
  if (isExportableHttpUrl(safe)) {
    cell.value = { text: safe, hyperlink: safe };
    cell.alignment = { wrapText: true, vertical: "top" };
    return;
  }
  cell.value = safe;
  cell.alignment = { wrapText: true, vertical: "top" };
}

export async function buildAuditionRankingExcelBuffer(rows: AuditionRankingExcelRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Bang xep hang Audition");
  sheet.addRow([...AUDITION_RANKING_EXPORT_HEADERS]);

  for (const { ranking: row, links } of rows) {
    const memberNames = formatRankingExportMemberNames(row.team.members);
    const memberEmails = formatRankingExportMemberEmails(row.team.members);
    const excelRow = sheet.addRow([
      excelSafeExportText(row.rank ?? "—"),
      excelSafeExportText(row.code),
      excelSafeExportText(row.team.teamName),
      excelSafeExportText(row.team.institution),
      excelSafeExportText(row.team.institutionProvinceOrCity),
      excelSafeExportText(row.aggregate ? formatAuditionScorePair(row.aggregate) : "chưa đủ 2 phiếu"),
      excelSafeExportText(
        row.scoreSource === "ADMIN_NORMALIZED" ? "Điểm chuẩn hóa BTC" : "Trung bình 2 Reviewer",
      ),
      memberNames,
      memberEmails,
      links.introVideoUrl,
      links.demoUrl,
      links.geminiConversationUrl,
      excelSafeExportText(auditionReviewScreeningLabel(row)),
      excelSafeExportText(finalistSelectionStatusLabel(row.team.registrationStatus)),
    ]);

    const lineCount = rankingExportMemberLineCount(row.team.members);
    excelRow.height = Math.max(18, lineCount * 16);

    setTextCell(excelRow.getCell(8), memberNames, true);
    setTextCell(excelRow.getCell(9), memberEmails, true);
    setUrlCell(excelRow.getCell(10), links.introVideoUrl);
    setUrlCell(excelRow.getCell(11), links.demoUrl);
    setUrlCell(excelRow.getCell(12), links.geminiConversationUrl);
  }

  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  const lastRow = Math.max(1, rows.length + 1);
  const lastCol = sheet.getColumn(AUDITION_RANKING_EXPORT_COLUMN_COUNT).letter;
  sheet.autoFilter = { from: "A1", to: `${lastCol}${lastRow}` };
  sheet.columns = [
    { width: 10 },
    { width: 14 },
    { width: 28 },
    { width: 36 },
    { width: 18 },
    { width: 14 },
    { width: 22 },
    { width: 32 },
    { width: 28 },
    { width: 40 },
    { width: 40 },
    { width: 40 },
    { width: 42 },
    { width: 28 },
  ];

  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
