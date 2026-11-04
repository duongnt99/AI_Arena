import { PassThrough } from "node:stream";
import type { Readable as ReadableStreamType } from "node:stream";
import { type Archiver, ZipArchive } from "archiver";
import ExcelJS from "exceljs";
import type { FileAsset, Submission, SubmissionVersion } from "@prisma/client";
import { formatInTimeZone } from "date-fns-tz";
import { prisma } from "@/lib/db/prisma";
import { APP_TIMEZONE } from "@/lib/dates";
import { getObjectReadable } from "@/lib/storage";
import {
  allocateUniqueFilename,
  buildSubmissionZipFolderName,
  isAdminSubmissionExportEligible,
} from "@/server/domain/admin-submission-export";
import { assignAuditionSubmissionCodes } from "@/server/domain/audition-submission-code";
import { countSubmissionVersionAttachments } from "@/server/domain/submission-version-assets";
import {
  SUBMISSION_EXPORT_WRAP_COLUMN_KEYS,
  submissionVersionExportExcelColumns,
  submissionVersionExportFieldValues,
} from "@/lib/submission-version-export";
import {
  buildSubmissionInfoTxt,
  buildSubmissionLinksTxt,
  type SubmissionZipInfoInput,
} from "@/server/domain/submission-zip-folder-text";
import { listAdminSubmissionsForExport } from "@/server/services/admin-submission-query";

const ANSWER_EXCEL_COLUMNS = submissionVersionExportExcelColumns();

function applyWrapTextToColumns(sheet: ExcelJS.Worksheet) {
  for (const key of SUBMISSION_EXPORT_WRAP_COLUMN_KEYS) {
    const column = sheet.getColumn(key);
    if (!column) continue;
    column.alignment = { wrapText: true, vertical: "top" };
  }
}

export const MAX_BULK_ZIP_BYTES = 3 * 1024 * 1024 * 1024;

const VERSION_ASSET_KEYS = [
  "introVideoAssetId",
  "supportingDocumentAssetId",
  "sourceArchiveAssetId",
  "promptLogAssetId",
] as const satisfies ReadonlyArray<keyof SubmissionVersion>;

type ExportRow = Awaited<ReturnType<typeof listAdminSubmissionsForExport>>[number];

export function exportFilenameStamp(date = new Date()): string {
  return formatInTimeZone(date, APP_TIMEZONE, "yyyyMMdd-HHmm");
}

function leaderProfile(row: ExportRow) {
  return row.registration.owner.profile;
}

function institutionCells(row: ExportRow) {
  const profile = leaderProfile(row);
  const ref = profile?.institutionRef;
  if (ref) {
    return { code: ref.code, name: ref.name };
  }
  const legacy = profile?.institution?.trim() || profile?.customInstitutionName?.trim() || "";
  return { code: "", name: legacy };
}

function collectVersionAssetIds(version: SubmissionVersion | null): string[] {
  if (!version) return [];
  return VERSION_ASSET_KEYS.flatMap((key) => {
    const id = version[key];
    return id ? [id] : [];
  });
}

export async function loadFileAssetsByIds(assetIds: string[]): Promise<Map<string, FileAsset>> {
  if (assetIds.length === 0) return new Map();
  const assets = await prisma.fileAsset.findMany({
    where: { id: { in: assetIds }, deletedAt: null },
  });
  return new Map(assets.map((asset) => [asset.id, asset]));
}

export async function buildAdminSubmissionsExcelBuffer(params: {
  competitionId: string;
  status?: ExportRow["status"] | "ALL";
  search?: string;
}): Promise<{ buffer: Buffer; filename: string; rowCount: number }> {
  const rows = await listAdminSubmissionsForExport(params);
  const codes = assignAuditionSubmissionCodes(rows.map((row) => row.id));
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("Submissions");
  sheet.columns = [
    { header: "submission_code", key: "submission_code", width: 18 },
    { header: "registration_code", key: "registration_code", width: 18 },
    { header: "team_code", key: "team_code", width: 14 },
    { header: "team_name", key: "team_name", width: 28 },
    { header: "submission_status", key: "submission_status", width: 16 },
    { header: "submitted_at", key: "submitted_at", width: 22 },
    { header: "leader_name", key: "leader_name", width: 24 },
    { header: "leader_email", key: "leader_email", width: 28 },
    { header: "institution_code", key: "institution_code", width: 14 },
    { header: "institution_name", key: "institution_name", width: 32 },
    ...ANSWER_EXCEL_COLUMNS,
    { header: "attachment_filenames", key: "attachment_filenames", width: 40 },
    { header: "attachment_count", key: "attachment_count", width: 16 },
  ];

  const allAssetIds = rows.flatMap((row) => collectVersionAssetIds(row.currentVersion));
  const assetMap = await loadFileAssetsByIds(allAssetIds);

  for (const row of rows) {
    const version = row.currentVersion;
    const assetIds = collectVersionAssetIds(version);
    const filenames = assetIds
      .map((id) => assetMap.get(id)?.originalFilename)
      .filter((name): name is string => Boolean(name));
    const institution = institutionCells(row);
    const submittedAt = row.submittedAt
      ? formatInTimeZone(row.submittedAt, APP_TIMEZONE, "yyyy-MM-dd HH:mm:ss")
      : "";
    const answerCells = submissionVersionExportFieldValues(version);
    sheet.addRow({
      submission_code: codes.get(row.id) ?? "",
      registration_code: row.registration.code,
      team_code: row.registration.team?.teamCode ?? "",
      team_name: row.registration.team?.teamName ?? row.registration.owner.name ?? "",
      submission_status: row.status,
      submitted_at: submittedAt,
      leader_name: row.registration.owner.name ?? leaderProfile(row)?.fullName ?? "",
      leader_email: row.registration.owner.email,
      institution_code: institution.code,
      institution_name: institution.name,
      ...answerCells,
      attachment_filenames: filenames.join("; "),
      attachment_count: countSubmissionVersionAttachments(version),
    });
  }

  applyWrapTextToColumns(sheet);

  const buffer = Buffer.from(await workbook.xlsx.writeBuffer());
  return {
    buffer,
    filename: `ai-arena-audition-submissions-${exportFilenameStamp()}.xlsx`,
    rowCount: rows.length,
  };
}

type SubmissionBundle = {
  submission: Pick<Submission, "id" | "status">;
  submittedAt: Date | null;
  registration: ExportRow["registration"];
  version: SubmissionVersion | null;
  auditionCode: string;
  folderName: string;
  files: FileAsset[];
};

function institutionFromRegistration(registration: ExportRow["registration"]) {
  const profile = registration.owner.profile;
  const ref = profile?.institutionRef;
  if (ref) {
    return { code: ref.code, name: ref.name };
  }
  const legacy = profile?.institution?.trim() || profile?.customInstitutionName?.trim() || "";
  return { code: "", name: legacy };
}

function buildZipInfoInput(bundle: SubmissionBundle): SubmissionZipInfoInput {
  const institution = institutionFromRegistration(bundle.registration);
  const profile = bundle.registration.owner.profile;
  const submittedAt = bundle.submittedAt
    ? formatInTimeZone(bundle.submittedAt, APP_TIMEZONE, "yyyy-MM-dd HH:mm:ss")
    : "";
  return {
    auditionCode: bundle.auditionCode,
    registrationCode: bundle.registration.code,
    teamCode: bundle.registration.team?.teamCode ?? "",
    teamName:
      bundle.registration.team?.teamName ??
      bundle.registration.owner.name ??
      bundle.registration.owner.email,
    submissionTitle: bundle.version?.submissionTitle ?? "",
    status: bundle.submission.status,
    submittedAt,
    leaderName: bundle.registration.owner.name ?? profile?.fullName ?? "",
    leaderEmail: bundle.registration.owner.email,
    institutionCode: institution.code,
    institutionName: institution.name,
    version: bundle.version,
  };
}

export async function loadExportableSubmissionBundle(submissionId: string): Promise<SubmissionBundle | null> {
  const item = await prisma.submission.findUnique({
    where: { id: submissionId },
    include: {
      currentVersion: true,
      registration: {
        include: {
          team: true,
          owner: { include: { profile: { include: { institutionRef: true } } } },
        },
      },
    },
  });
  if (!item || item.deletedAt) return null;
  if (
    !isAdminSubmissionExportEligible({
      status: item.status,
      deletedAt: item.deletedAt,
      currentVersionId: item.currentVersionId,
      registrationStatus: item.registration.status,
    })
  ) {
    return null;
  }
  const codes = assignAuditionSubmissionCodes([item.id]);
  const auditionCode = codes.get(item.id) ?? "";
  const teamName =
    item.registration.team?.teamName ?? item.registration.owner.name ?? item.registration.owner.email;
  const folderName = buildSubmissionZipFolderName({
    auditionCode,
    teamCode: item.registration.team?.teamCode ?? null,
    teamName,
  });
  const assetIds = collectVersionAssetIds(item.currentVersion);
  const assetMap = await loadFileAssetsByIds(assetIds);
  const files = assetIds.map((id) => assetMap.get(id)).filter((file): file is FileAsset => Boolean(file));
  return {
    submission: { id: item.id, status: item.status },
    submittedAt: item.submittedAt,
    registration: item.registration,
    version: item.currentVersion,
    auditionCode,
    folderName,
    files,
  };
}

async function appendAssetToArchive(
  archive: Archiver,
  asset: FileAsset,
  entryPath: string,
  missing: string[],
) {
  try {
    const nodeStream = await getObjectReadable(asset.objectKey);
    archive.append(nodeStream, { name: entryPath });
  } catch {
    missing.push(asset.originalFilename);
    archive.append(`Không tải được tệp từ kho lưu trữ: ${asset.originalFilename}\n`, {
      name: `${entryPath}.missing.txt`,
    });
  }
}

export async function appendSubmissionFolderToArchive(
  archive: Archiver,
  bundle: SubmissionBundle,
  missing: string[],
) {
  const infoInput = buildZipInfoInput(bundle);
  archive.append(Buffer.from(buildSubmissionInfoTxt(infoInput), "utf8"), {
    name: `${bundle.folderName}/submission-info.txt`,
  });
  archive.append(Buffer.from(buildSubmissionLinksTxt(bundle.version), "utf8"), {
    name: `${bundle.folderName}/links.txt`,
  });

  const used = new Set<string>();
  for (const file of bundle.files) {
    const filename = allocateUniqueFilename(used, file.originalFilename);
    const entryPath = `${bundle.folderName}/${filename}`;
    await appendAssetToArchive(archive, file, entryPath, missing);
  }
}

export function createZipResponseStream(populate: (archive: Archiver) => Promise<void>): ReadableStreamType {
  const archive = new ZipArchive({ zlib: { level: 1 } });
  const passthrough = new PassThrough();
  archive.pipe(passthrough);
  void populate(archive)
    .then(() => archive.finalize())
    .catch((error) => {
      archive.abort();
      passthrough.destroy(error instanceof Error ? error : new Error(String(error)));
    });
  return passthrough;
}

export async function streamSingleSubmissionZip(bundle: SubmissionBundle): Promise<{
  stream: ReadableStreamType;
  filename: string;
  fileCount: number;
}> {
  if (bundle.files.length === 0) {
    throw new Error("NO_ATTACHMENTS");
  }
  if (bundle.files.length === 1) {
    const file = bundle.files[0];
    const nodeStream = await getObjectReadable(file.objectKey);
    return {
      stream: nodeStream,
      filename: allocateUniqueFilename(new Set(), file.originalFilename),
      fileCount: 1,
    };
  }
  const missing: string[] = [];
  const stream = createZipResponseStream(async (archive) => {
    await appendSubmissionFolderToArchive(archive, bundle, missing);
  });
  return {
    stream,
    filename: `${bundle.folderName}.zip`,
    fileCount: bundle.files.length,
  };
}

async function buildManifestBuffer(rows: ExportRow[], codes: Map<string, string>, assetMap: Map<string, FileAsset>) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("manifest");
  sheet.columns = [
    { header: "submission_code", key: "submission_code", width: 18 },
    { header: "team_code", key: "team_code", width: 14 },
    { header: "team_name", key: "team_name", width: 28 },
    { header: "submission_status", key: "submission_status", width: 16 },
    { header: "submitted_at", key: "submitted_at", width: 22 },
    { header: "zip_folder", key: "zip_folder", width: 40 },
    ...ANSWER_EXCEL_COLUMNS,
    { header: "attachment_filenames", key: "attachment_filenames", width: 48 },
    { header: "attachment_count", key: "attachment_count", width: 16 },
  ];
  for (const row of rows) {
    const version = row.currentVersion;
    const assetIds = collectVersionAssetIds(version);
    const filenames = assetIds
      .map((id) => assetMap.get(id)?.originalFilename)
      .filter((name): name is string => Boolean(name));
    const teamName = row.registration.team?.teamName ?? row.registration.owner.name ?? "";
    const auditionCode = codes.get(row.id) ?? "";
    const submittedAt = row.submittedAt
      ? formatInTimeZone(row.submittedAt, APP_TIMEZONE, "yyyy-MM-dd HH:mm:ss")
      : "";
    const answerCells = submissionVersionExportFieldValues(version);
    sheet.addRow({
      submission_code: auditionCode,
      team_code: row.registration.team?.teamCode ?? "",
      team_name: teamName,
      submission_status: row.status,
      submitted_at: submittedAt,
      zip_folder: buildSubmissionZipFolderName({
        auditionCode,
        teamCode: row.registration.team?.teamCode ?? null,
        teamName,
      }),
      ...answerCells,
      attachment_filenames: filenames.join("; "),
      attachment_count: countSubmissionVersionAttachments(version),
    });
  }
  applyWrapTextToColumns(sheet);
  return Buffer.from(await workbook.xlsx.writeBuffer());
}

export async function validateBulkSubmissionZip(params: {
  competitionId: string;
  status?: ExportRow["status"] | "ALL";
  search?: string;
}): Promise<
  | { ok: true; submissionCount: number; totalBytes: number; fileCount: number }
  | { ok: false; reason: "TOO_LARGE"; totalBytes: number; maxBytes: number }
  | { ok: false; reason: "EMPTY" }
> {
  const rows = await listAdminSubmissionsForExport(params);
  if (rows.length === 0) {
    return { ok: false, reason: "EMPTY" };
  }
  const allAssetIds = rows.flatMap((row) => collectVersionAssetIds(row.currentVersion));
  const assetMap = await loadFileAssetsByIds(allAssetIds);
  const totalBytes = [...assetMap.values()].reduce((sum, asset) => sum + asset.sizeBytes, 0);
  if (totalBytes > MAX_BULK_ZIP_BYTES) {
    return { ok: false, reason: "TOO_LARGE", totalBytes, maxBytes: MAX_BULK_ZIP_BYTES };
  }
  return {
    ok: true,
    submissionCount: rows.length,
    totalBytes,
    fileCount: assetMap.size,
  };
}

export async function prepareBulkSubmissionZip(params: {
  competitionId: string;
  status?: ExportRow["status"] | "ALL";
  search?: string;
}): Promise<
  | { ok: true; stream: ReadableStreamType; filename: string; submissionCount: number }
  | { ok: false; reason: "TOO_LARGE"; totalBytes: number; maxBytes: number }
  | { ok: false; reason: "EMPTY" }
> {
  const rows = await listAdminSubmissionsForExport(params);
  if (rows.length === 0) {
    return { ok: false, reason: "EMPTY" };
  }
  const codes = assignAuditionSubmissionCodes(rows.map((row) => row.id));
  const allAssetIds = rows.flatMap((row) => collectVersionAssetIds(row.currentVersion));
  const assetMap = await loadFileAssetsByIds(allAssetIds);
  const totalBytes = [...assetMap.values()].reduce((sum, asset) => sum + asset.sizeBytes, 0);
  if (totalBytes > MAX_BULK_ZIP_BYTES) {
    return { ok: false, reason: "TOO_LARGE", totalBytes, maxBytes: MAX_BULK_ZIP_BYTES };
  }

  const bundles: SubmissionBundle[] = rows.map((row) => {
    const auditionCode = codes.get(row.id) ?? "";
    const teamName = row.registration.team?.teamName ?? row.registration.owner.name ?? row.registration.owner.email;
    const assetIds = collectVersionAssetIds(row.currentVersion);
    const files = assetIds.map((id) => assetMap.get(id)).filter((file): file is FileAsset => Boolean(file));
    return {
      submission: { id: row.id, status: row.status },
      submittedAt: row.submittedAt,
      registration: row.registration,
      version: row.currentVersion,
      auditionCode,
      folderName: buildSubmissionZipFolderName({
        auditionCode,
        teamCode: row.registration.team?.teamCode ?? null,
        teamName,
      }),
      files,
    };
  });

  const manifestBuffer = await buildManifestBuffer(rows, codes, assetMap);
  const missing: string[] = [];
  const stream = createZipResponseStream(async (archive) => {
    archive.append(manifestBuffer, { name: "_manifest.xlsx" });
    for (const bundle of bundles) {
      await appendSubmissionFolderToArchive(archive, bundle, missing);
    }
  });

  return {
    ok: true,
    stream,
    filename: `ai-arena-audition-submissions-${exportFilenameStamp()}.zip`,
    submissionCount: rows.length,
  };
}
