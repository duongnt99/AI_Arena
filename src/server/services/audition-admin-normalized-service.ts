import { createHash } from "node:crypto";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db/prisma";
import { writeAuditLog } from "@/lib/audit";
import { normalizeAuditReason } from "@/config/field-limits";
import {
  AUDITION_OFFICIAL_APPLY_CONFIRM,
  AUDITION_OFFICIAL_IMPORT_HEADERS,
  AUDITION_OFFICIAL_IMPORT_SHEET,
  buildOfficialReviewSourceFingerprint,
  importHeaderMatches,
  parseOfficialNormalizedScore,
  resolveSubmissionIdFromAudCode,
} from "@/server/domain/audition-official-scores";
import Decimal from "decimal.js";
import { rankAuditionBoard, type AuditionRankRow } from "@/server/domain/audition-ranking";
import { aggregateScores } from "@/server/domain/scoring";
import { rankSubmissions } from "@/server/services/review-service";
import { getActiveAuditionScoreCalibrationRun } from "@/server/services/audition-score-calibration-service";
import {
  assessAuditionOfficialExportGate,
  loadAuditionOfficialExportRows,
  officialExportFingerprintRows,
} from "@/server/services/audition-official-export-service";
import {
  getActiveAuditionAdminNormalizedBatch,
  hasActiveAuditionAdminNormalizedBatch,
} from "@/server/services/audition-admin-normalized-repository";
import { parseCompetitionSettings } from "@/config/competition-settings";
import { Prisma } from "@prisma/client";

const APPLY_LOCK_NS = "audition_admin_normalized_apply";

async function auditionResultsPublished(competitionId: string): Promise<boolean> {
  const published = await prisma.selectionSnapshot.count({
    where: { competitionId, publishedAt: { not: null } },
  });
  return published > 0;
}

export {
  getActiveAuditionAdminNormalizedBatch,
  hasActiveAuditionAdminNormalizedBatch,
  loadActiveNormalizedScoreMap,
} from "@/server/services/audition-admin-normalized-repository";

export async function assertCanManageOfficialAuditionScores(competitionId: string) {
  if (await auditionResultsPublished(competitionId)) {
    throw new Error("Kết quả Audition đã công bố — không thể áp dụng điểm chuẩn mới.");
  }
  const calibration = await getActiveAuditionScoreCalibrationRun(competitionId);
  if (calibration) {
    throw new Error(
      "Đang có đợt hiệu chỉnh ACTIVE — kết thúc hiệu chỉnh trước khi chốt điểm BTC.",
    );
  }
  const gate = await assessAuditionOfficialExportGate(competitionId);
  if (!gate.ready) {
    throw new Error(
      `Chưa đủ phiếu SUBMITTED (${gate.completeCount}/${gate.eligibleCount} bài). Hoàn tất chấm/hiệu chỉnh trước khi chốt.`,
    );
  }
}

export type NormalizedImportPreviewRow = {
  audCode: string;
  submissionTitle: string;
  teamName: string;
  normalizedScore: string;
  reviewerAverage: string | null;
  delta: string | null;
  oldRank: number | null;
  newRank: number | null;
};

export type NormalizedImportPreview = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  rows: NormalizedImportPreviewRow[];
  sourceFingerprint: string;
  currentFingerprint: string;
  fingerprintStale: boolean;
  eligibleCount: number;
};

function parseImportSheet(workbook: ExcelJS.Workbook): Array<Record<string, string>> {
  const sheet =
    workbook.getWorksheet(AUDITION_OFFICIAL_IMPORT_SHEET) ??
    workbook.worksheets.find((ws) => ws.rowCount > 0);
  if (!sheet) throw new Error("Không tìm thấy sheet dữ liệu trong file Excel.");
  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell((cell, col) => {
    headers[col - 1] = String(cell.value ?? "").trim();
  });
  for (let i = 0; i < AUDITION_OFFICIAL_IMPORT_HEADERS.length; i++) {
    if (!importHeaderMatches(headers[i] ?? "", AUDITION_OFFICIAL_IMPORT_HEADERS[i])) {
      throw new Error(
        `Header cột ${i + 1} phải là "${AUDITION_OFFICIAL_IMPORT_HEADERS[i]}" (nhận: "${headers[i] ?? ""}").`,
      );
    }
  }
  const parsed: Array<Record<string, string>> = [];
  for (let r = 2; r <= sheet.rowCount; r++) {
    const row = sheet.getRow(r);
    const id = String(row.getCell(1).value ?? "").trim();
    if (!id) continue;
    parsed.push({
      ID: id,
      title: String(row.getCell(2).value ?? "").trim(),
      team: String(row.getCell(3).value ?? "").trim(),
      score: String(row.getCell(4).value ?? "").trim(),
    });
  }
  return parsed;
}

function rankMap(rows: AuditionRankRow[]): Map<string, number | null> {
  return new Map(rows.map((row) => [row.submissionId, row.rank]));
}

export async function previewAuditionAdminNormalizedImport(params: {
  competitionId: string;
  fileBuffer: Buffer;
  fileName?: string;
}): Promise<NormalizedImportPreview> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const exportRows = await loadAuditionOfficialExportRows(params.competitionId);
  const eligible = exportRows.map((row) => ({
    submissionId: row.submissionId,
    audCode: row.audCode,
    submissionTitle: row.submissionTitle,
    teamName: row.teamName,
  }));
  const currentFingerprint = buildOfficialReviewSourceFingerprint(
    officialExportFingerprintRows(exportRows),
  );

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(params.fileBuffer as unknown as ExcelJS.Buffer);
  let parsed: Array<Record<string, string>>;
  try {
    parsed = parseImportSheet(workbook);
  } catch (error) {
    return {
      ok: false,
      errors: [error instanceof Error ? error.message : "File không hợp lệ."],
      warnings: [],
      rows: [],
      sourceFingerprint: "",
      currentFingerprint,
      fingerprintStale: false,
      eligibleCount: eligible.length,
    };
  }

  if (parsed.length !== eligible.length) {
    errors.push(`File có ${parsed.length} dòng; hệ thống yêu cầu đúng ${eligible.length} bài eligible.`);
  }

  const seen = new Set<string>();
  const scoreBySubmission = new Map<string, string>();
  for (const line of parsed) {
    const submissionId = resolveSubmissionIdFromAudCode(line.ID, eligible);
    if (!submissionId) {
      errors.push(`ID không hợp lệ hoặc không thuộc danh sách eligible: ${line.ID}`);
      continue;
    }
    const code = eligible.find((e) => e.submissionId === submissionId)?.audCode ?? line.ID;
    if (seen.has(submissionId)) {
      errors.push(`ID trùng: ${code}`);
      continue;
    }
    seen.add(submissionId);
    const scoreResult = parseOfficialNormalizedScore(line.score);
    if (!scoreResult.ok) {
      errors.push(`${code}: ${scoreResult.message}`);
      continue;
    }
    scoreBySubmission.set(submissionId, scoreResult.value);
  }

  for (const item of eligible) {
    if (!seen.has(item.submissionId)) {
      errors.push(`Thiếu ID: ${item.audCode}`);
    }
  }

  const competition = await prisma.competition.findUniqueOrThrow({ where: { id: params.competitionId } });
  const settings = parseCompetitionSettings(competition.settings);
  const beforeRanking = await rankSubmissions(params.competitionId);
  const beforeRanks = rankMap(beforeRanking);

  const afterRanking = rankAuditionBoard(
    exportRows.map((row) => {
      const before = beforeRanking.find((r) => r.submissionId === row.submissionId);
      const reviewerTotals = row.reviewers.map((r) => r.scoreRaw).filter(Boolean);
      const feasibility = before?.feasibilityAverage ?? "0";
      const creativity = before?.creativityAverage ?? "0";
      return {
        submissionId: row.submissionId,
        registrationId: before?.registrationId ?? row.submissionId,
        code: row.audCode,
        eligible: true,
        reviewerTotals,
        feasibilityRaw: [feasibility, feasibility],
        creativityRaw: [creativity, creativity],
        adminNormalizedTotal: scoreBySubmission.get(row.submissionId) ?? null,
      };
    }),
    settings.finalistCount,
  );
  const afterRanks = rankMap(afterRanking);

  const rows: NormalizedImportPreviewRow[] = eligible
    .filter((item) => scoreBySubmission.has(item.submissionId))
    .map((item) => {
      const exportRow = exportRows.find((r) => r.submissionId === item.submissionId);
      const totals = exportRow?.reviewers.map((r) => r.scoreRaw).filter(Boolean) ?? [];
      const reviewerAverage =
        totals.length === 2 ? aggregateScores(totals)?.toString() ?? null : null;
      const normalizedScore = scoreBySubmission.get(item.submissionId)!;
      const delta =
        reviewerAverage != null
          ? new Decimal(normalizedScore).minus(reviewerAverage).abs().toString()
          : null;
      return {
        audCode: item.audCode,
        submissionTitle: item.submissionTitle,
        teamName: item.teamName,
        normalizedScore,
        reviewerAverage,
        delta,
        oldRank: beforeRanks.get(item.submissionId) ?? null,
        newRank: afterRanks.get(item.submissionId) ?? null,
      };
    });

  try {
    await assertCanManageOfficialAuditionScores(params.competitionId);
  } catch (error) {
    warnings.push(error instanceof Error ? error.message : "Không thể áp dụng ngay.");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    rows,
    sourceFingerprint: currentFingerprint,
    currentFingerprint,
    fingerprintStale: false,
    eligibleCount: eligible.length,
  };
}

export async function applyAuditionAdminNormalizedImport(params: {
  actorUserId: string;
  competitionId: string;
  reason: string;
  confirm: string;
  fileBuffer: Buffer;
  fileName?: string;
  expectedFingerprint: string;
}) {
  if (params.confirm !== AUDITION_OFFICIAL_APPLY_CONFIRM) {
    throw new Error(`Gõ ${AUDITION_OFFICIAL_APPLY_CONFIRM} để xác nhận.`);
  }
  const reason = normalizeAuditReason(params.reason);
  const preview = await previewAuditionAdminNormalizedImport({
    competitionId: params.competitionId,
    fileBuffer: params.fileBuffer,
    fileName: params.fileName,
  });
  if (!preview.ok) {
    throw new Error(preview.errors.join(" "));
  }
  if (params.expectedFingerprint !== preview.currentFingerprint) {
    throw new Error(
      "Dữ liệu chấm nguồn đã thay đổi sau khi Export — xuất lại Excel và đối chiếu trước khi áp dụng.",
    );
  }
  await assertCanManageOfficialAuditionScores(params.competitionId);

  const exportRows = await loadAuditionOfficialExportRows(params.competitionId);
  const fileSha = createHash("sha256").update(params.fileBuffer).digest("hex");

  const batch = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${APPLY_LOCK_NS}), hashtext(${params.competitionId}))`;
      await assertCanManageOfficialAuditionScores(params.competitionId);

      await tx.auditionAdminNormalizedScoreBatch.updateMany({
        where: { competitionId: params.competitionId, status: "ACTIVE" },
        data: { status: "SUPERSEDED", supersededAt: new Date() },
      });

      const created = await tx.auditionAdminNormalizedScoreBatch.create({
        data: {
          competitionId: params.competitionId,
          status: "ACTIVE",
          reason,
          appliedById: params.actorUserId,
          sourceFingerprint: preview.currentFingerprint,
          rowCount: preview.rows.length,
        },
      });

      await tx.auditionAdminNormalizedScore.createMany({
        data: preview.rows.map((row) => {
          const submissionId = resolveSubmissionIdFromAudCode(
            row.audCode,
            exportRows.map((e) => ({ submissionId: e.submissionId, audCode: e.audCode })),
          );
          if (!submissionId) throw new Error(`Không map được ID ${row.audCode}`);
          return {
            batchId: created.id,
            submissionId,
            audCode: row.audCode,
            normalizedScore: new Prisma.Decimal(row.normalizedScore),
          };
        }),
      });

      await tx.auditionAdminNormalizedImport.create({
        data: {
          batchId: created.id,
          competitionId: params.competitionId,
          fileName: params.fileName ?? null,
          fileSha256: fileSha,
          previewSummary: preview,
        },
      });

      return created;
    },
    { timeout: 60_000, maxWait: 15_000 },
  );

  await writeAuditLog({
    actorUserId: params.actorUserId,
    competitionId: params.competitionId,
    action: "audition.admin_normalized_apply",
    entityType: "AuditionAdminNormalizedScoreBatch",
    entityId: batch.id,
    reason,
    after: { rowCount: preview.rows.length, sourceFingerprint: preview.currentFingerprint },
  });

  return { batchId: batch.id, rowCount: preview.rows.length };
}

export async function buildOfficialImportTemplateBuffer(competitionId: string): Promise<Buffer> {
  const rows = await loadAuditionOfficialExportRows(competitionId);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(AUDITION_OFFICIAL_IMPORT_SHEET);
  sheet.addRow([...AUDITION_OFFICIAL_IMPORT_HEADERS]);
  for (const row of rows) {
    sheet.addRow([row.audCode, row.submissionTitle, row.teamName, ""]);
  }
  sheet.getRow(1).font = { bold: true };
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
