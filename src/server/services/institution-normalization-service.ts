import ExcelJS from "exceljs";
import { prisma } from "@/lib/db/prisma";
import { excelCellText } from "@/server/domain/audition-submission-code";
import {
  INSTITUTION_NORMALIZATION_HEADERS,
  canonicalInstitutionUpdate,
  classifyInstitutionNormalization,
  manualInstitutionWrite,
  normalizationExportRecord,
  planInstitutionNormalization,
  planManualInstitutionAssignment,
  shouldExportForNormalization,
  VNU_MEMBER_SCHOOL_CODES,
  type CatalogSchool,
  type NormalizationExportRow,
  type NormalizationImportInput,
  type NormalizationPlan,
  type NormalizationRegistration,
  type UnstandardizedTeamRow,
} from "@/server/domain/institution-normalization";

export type { UnstandardizedTeamRow };

const SHEET_NAME = "Normalization";

type LeaderProfile = {
  fullName: string;
  phoneNumber: string | null;
  institution: string | null;
  institutionId: string | null;
  customInstitutionName: string | null;
  shortBio: string | null;
  provinceOrCity: string | null;
  institutionRef: { id: string; code: string; name: string } | null;
};

type LoadedRegistration = {
  id: string;
  code: string;
  team: {
    teamName: string;
    shortIntroduction: string | null;
    institutionSummary: string | null;
    leaderUserId: string;
    leader: { id: string; email: string; name: string | null; profile: LeaderProfile | null };
  } | null;
  owner: { id: string; email: string; name: string | null; profile: LeaderProfile | null };
  submissions: Array<{
    currentVersion: {
      submissionTitle: string;
      solutionSummary: string;
      problemStatement: string;
      targetUsers: string;
      additionalNotes: string | null;
    } | null;
  }>;
};

const registrationInclude = {
  team: {
    include: {
      leader: {
        include: { profile: { include: { institutionRef: true } } },
      },
    },
  },
  owner: { include: { profile: { include: { institutionRef: true } } } },
  submissions: {
    where: { deletedAt: null },
    orderBy: { updatedAt: "desc" as const },
    take: 1,
    include: { currentVersion: true },
  },
};

export async function loadInstitutionCatalog(): Promise<CatalogSchool[]> {
  return prisma.institution.findMany({
    where: { active: true },
    select: { id: true, code: true, name: true },
    orderBy: { code: "asc" },
  });
}

function leaderOf(registration: LoadedRegistration) {
  return registration.team?.leader ?? registration.owner;
}

function toRegistrationRecord(registration: LoadedRegistration): {
  record: NormalizationRegistration;
  classification: ReturnType<typeof classifyInstitutionNormalization>;
  profile: LeaderProfile | null;
  leaderEmail: string;
  leaderName: string;
  leaderPhone: string;
} {
  const leader = leaderOf(registration);
  const profile = leader.profile;
  const classification = classifyInstitutionNormalization({
    institutionId: profile?.institutionId,
    institutionCode: profile?.institutionRef?.code,
    institutionName: profile?.institutionRef?.name,
    rawInstitution: profile?.institution,
    customInstitutionName: profile?.customInstitutionName,
  });
  const fromLabel =
    classification.rawInstitution ||
    classification.currentSchoolName ||
    profile?.customInstitutionName ||
    profile?.institution ||
    "Chưa có trường";
  return {
    classification,
    profile,
    leaderEmail: leader.email,
    leaderName: profile?.fullName || leader.name || "",
    leaderPhone: profile?.phoneNumber ?? "",
    record: {
      registrationId: registration.id,
      registrationCode: registration.code,
      teamName: registration.team?.teamName || profile?.fullName || leader.name || registration.code,
      leaderUserId: leader.id,
      currentInstitutionId: profile?.institutionId ?? null,
      currentSchoolCode: classification.currentSchoolCode || null,
      currentSchoolName: classification.currentSchoolName || null,
      rawInstitution: classification.rawInstitution,
      fromLabel,
      hasProfile: Boolean(profile),
    },
  };
}

async function loadRegistrations(competitionId: string): Promise<LoadedRegistration[]> {
  return prisma.registration.findMany({
    where: { competitionId, deletedAt: null, status: { not: "WITHDRAWN" } },
    include: registrationInclude,
    orderBy: { code: "asc" },
  });
}

export async function summarizeInstitutionNormalization(competitionId: string): Promise<{
  total: number;
  genericVnu: number;
  otherUnstandardized: number;
  queue: UnstandardizedTeamRow[];
}> {
  const registrations = await loadRegistrations(competitionId);
  let genericVnu = 0;
  let otherUnstandardized = 0;
  const queue: UnstandardizedTeamRow[] = [];
  for (const registration of registrations) {
    const mapped = toRegistrationRecord(registration);
    if (!shouldExportForNormalization(mapped.classification)) continue;
    if (mapped.classification.status === "generic_vnu") genericVnu += 1;
    else otherUnstandardized += 1;
    queue.push({
      registrationId: String(registration.id),
      code: String(registration.code),
      teamName: String(mapped.record.teamName),
      currentLabel: String(mapped.record.fromLabel),
      status: mapped.classification.status,
      reason: String(mapped.classification.reason),
    });
  }
  return {
    total: genericVnu + otherUnstandardized,
    genericVnu,
    otherUnstandardized,
    queue,
  };
}

function exportRow(registration: LoadedRegistration): NormalizationExportRow | null {
  const mapped = toRegistrationRecord(registration);
  if (!shouldExportForNormalization(mapped.classification)) return null;
  const version = registration.submissions[0]?.currentVersion;
  return normalizationExportRecord({
    registrationCode: registration.code,
    teamName: mapped.record.teamName,
    leaderFullName: mapped.leaderName,
    leaderEmail: mapped.leaderEmail,
    leaderPhone: mapped.leaderPhone,
    leaderCurrentInstitution: mapped.record.fromLabel,
    leaderProfileDescription: mapped.profile?.shortBio ?? "",
    leaderProvinceOrLocation: mapped.profile?.provinceOrCity ?? "",
    teamDescription: [registration.team?.shortIntroduction, registration.team?.institutionSummary]
      .filter(Boolean)
      .join(" · "),
    submissionTitle: version?.submissionTitle ?? "",
    submissionSummary: version?.solutionSummary ?? "",
    problemStatement: version?.problemStatement ?? "",
    targetUsers: version?.targetUsers ?? "",
    additionalNotes: version?.additionalNotes ?? "",
    rawInstitution: mapped.classification.rawInstitution,
    currentSchoolCode: mapped.classification.currentSchoolCode,
    currentSchoolName: mapped.classification.currentSchoolName,
    normalizationStatus: mapped.classification.status,
    normalizationReason: mapped.classification.reason,
  });
}

export async function buildInstitutionNormalizationExport(competitionId: string): Promise<{
  buffer: Buffer;
  summary: { total: number; genericVnu: number; otherUnstandardized: number };
}> {
  const [registrations, catalog] = await Promise.all([
    loadRegistrations(competitionId),
    loadInstitutionCatalog(),
  ]);
  const rows = registrations.flatMap((registration) => {
    const row = exportRow(registration);
    return row ? [row] : [];
  });
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(SHEET_NAME);
  sheet.addRow([...INSTITUTION_NORMALIZATION_HEADERS]);
  for (const row of rows) {
    sheet.addRow([
      excelCellText(row.registrationCode),
      excelCellText(row.teamName),
      excelCellText(row.leaderFullName),
      excelCellText(row.leaderEmail),
      excelCellText(row.leaderPhone),
      excelCellText(row.leaderCurrentInstitution),
      excelCellText(row.leaderProfileDescription),
      excelCellText(row.leaderProvinceOrLocation),
      excelCellText(row.teamDescription),
      excelCellText(row.submissionTitle),
      excelCellText(row.submissionSummary),
      excelCellText(row.problemStatement),
      excelCellText(row.targetUsers),
      excelCellText(row.additionalNotes),
      excelCellText(row.rawInstitution),
      excelCellText(row.currentSchoolCode),
      excelCellText(row.currentSchoolName),
      excelCellText(row.normalizationStatus),
      excelCellText(row.normalizationReason),
      "",
      "",
      "",
    ]);
  }
  const codes = workbook.addWorksheet("SchoolCodes");
  codes.addRow(["code", "name", "vnu_member"]);
  const memberCodes = new Set<string>(VNU_MEMBER_SCHOOL_CODES);
  for (const school of catalog) {
    if (school.code.toUpperCase() === "VNU") continue;
    codes.addRow([school.code, school.name, memberCodes.has(school.code.toUpperCase()) ? "yes" : ""]);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(buffer),
    summary: {
      total: rows.length,
      genericVnu: rows.filter((row) => row.normalizationStatus === "generic_vnu").length,
      otherUnstandardized: rows.filter((row) => row.normalizationStatus === "unstandardized").length,
    },
  };
}

function cellText(value: ExcelJS.CellValue): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") return String(value);
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object") {
    if ("richText" in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => (part && typeof part.text === "string" ? part.text : "")).join("");
    }
    if ("text" in value && typeof value.text === "string") return value.text;
    if ("result" in value) return cellText(value.result as ExcelJS.CellValue);
  }
  return "";
}

export type NormalizationSheetRead = {
  rows: NormalizationImportInput[];
  issues: Array<{ rowNumber: number; message: string }>;
};

export function readNormalizationSheet(workbook: ExcelJS.Workbook): NormalizationSheetRead {
  const sheet = workbook.worksheets.find((item) => item.name.trim().toLowerCase() === SHEET_NAME.toLowerCase());
  if (!sheet) {
    return { rows: [], issues: [{ rowNumber: 0, message: "Thiếu sheet Normalization." }] };
  }
  const headerIndex = new Map<string, number>();
  sheet.getRow(1).eachCell((cell, col) => {
    const key = cellText(cell.value).trim().toLowerCase().replace(/\s+/g, "_");
    if (key) headerIndex.set(key, col);
  });
  const codeCol = headerIndex.get("registration_code");
  const schoolCol = headerIndex.get("normalized_school_code");
  const noteCol = headerIndex.get("btc_note");
  const issues: NormalizationSheetRead["issues"] = [];
  if (!codeCol) issues.push({ rowNumber: 1, message: "Thiếu cột registration_code." });
  if (!schoolCol) issues.push({ rowNumber: 1, message: "Thiếu cột normalized_school_code." });
  if (issues.length || !codeCol || !schoolCol) return { rows: [], issues };

  const rows: NormalizationImportInput[] = [];
  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const registrationCode = cellText(row.getCell(codeCol).value).trim();
    const normalizedSchoolCode = cellText(row.getCell(schoolCol).value).trim();
    const btcNote = noteCol ? cellText(row.getCell(noteCol).value).trim() : "";
    if (!registrationCode && !normalizedSchoolCode && !btcNote) return;
    rows.push({ rowNumber, registrationCode, normalizedSchoolCode, btcNote });
  });
  return { rows, issues };
}

export async function parseNormalizationWorkbook(fileBuffer: Buffer): Promise<NormalizationSheetRead> {
  if (!fileBuffer.length) {
    return { rows: [], issues: [{ rowNumber: 0, message: "File Excel trống hoặc không đọc được." }] };
  }
  try {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(fileBuffer as unknown as ExcelJS.Buffer);
    return readNormalizationSheet(workbook);
  } catch {
    return { rows: [], issues: [{ rowNumber: 0, message: "File không phải Excel .xlsx hợp lệ." }] };
  }
}

async function planFile(competitionId: string, fileBuffer: Buffer): Promise<NormalizationPlan> {
  const parsed = await parseNormalizationWorkbook(fileBuffer);
  if (parsed.issues.length > 0) {
    return { ok: false, issues: parsed.issues, changes: [], unchanged: 0 };
  }
  const [registrations, catalog] = await Promise.all([
    loadRegistrations(competitionId),
    loadInstitutionCatalog(),
  ]);
  const records = registrations.map((registration) => toRegistrationRecord(registration).record);
  return planInstitutionNormalization(parsed.rows, records, catalog);
}

export async function previewInstitutionNormalization(params: {
  competitionId: string;
  fileBuffer: Buffer;
}): Promise<NormalizationPlan> {
  return planFile(params.competitionId, params.fileBuffer);
}

export async function applyInstitutionNormalization(params: {
  actorUserId: string;
  competitionId: string;
  fileBuffer: Buffer;
}): Promise<{ applied: number; unchanged: number }> {
  const plan = await planFile(params.competitionId, params.fileBuffer);
  if (!plan.ok) {
    const lines = plan.issues.slice(0, 8).map((issue) => `Dòng ${issue.rowNumber}: ${issue.message}`);
    throw new Error(lines.join("\n") || "File không hợp lệ.");
  }
  if (plan.changes.length === 0) {
    return { applied: 0, unchanged: plan.unchanged };
  }
  await prisma.$transaction(async (tx) => {
    for (const change of plan.changes) {
      await tx.participantProfile.update({
        where: { userId: change.leaderUserId },
        data: canonicalInstitutionUpdate(change),
      });
      await tx.auditLog.create({
        data: {
          actorUserId: params.actorUserId,
          competitionId: params.competitionId,
          action: "institution.normalize",
          entityType: "Registration",
          entityId: change.registrationId,
          before: { schoolCode: change.previousCode, schoolName: change.previousName },
          after: { schoolCode: change.toCode, schoolName: change.toName },
          reason: change.btcNote || null,
        },
      });
    }
  });
  return { applied: plan.changes.length, unchanged: plan.unchanged };
}

export async function assignRegistrationInstitution(params: {
  actorUserId: string;
  registrationId: string;
  institutionId: string;
  reason: string;
}): Promise<{ ok: true; unchanged: boolean; message: string } | { ok: false; message: string }> {
  const registration = await prisma.registration.findFirst({
    where: { id: params.registrationId, deletedAt: null },
    include: {
      team: { include: { leader: { include: { profile: { include: { institutionRef: true } } } } } },
      owner: { include: { profile: { include: { institutionRef: true } } } },
    },
  });
  if (!registration) return { ok: false, message: "Không tìm thấy hồ sơ." };
  const leader = registration.team?.leader ?? registration.owner;
  const profile = leader.profile;
  const school = params.institutionId
    ? await prisma.institution.findFirst({
        where: { id: params.institutionId, active: true },
        select: { id: true, code: true, name: true },
      })
    : null;
  const plan = planManualInstitutionAssignment({
    hasProfile: Boolean(profile),
    currentInstitutionId: profile?.institutionId ?? null,
    currentSchoolCode: profile?.institutionRef?.code ?? null,
    currentSchoolName: profile?.institutionRef?.name ?? null,
    rawInstitution: profile?.institution ?? profile?.customInstitutionName ?? "",
    school,
    reason: params.reason,
  });
  if (!plan.ok) return plan;
  if (plan.unchanged) {
    return { ok: true, unchanged: true, message: "Trường chuẩn đã đúng, không ghi lại." };
  }
  await prisma.$transaction(async (tx) => {
    await tx.participantProfile.update({
      where: { userId: leader.id },
      data: manualInstitutionWrite(plan),
    });
    await tx.auditLog.create({
      data: {
        actorUserId: params.actorUserId,
        competitionId: registration.competitionId,
        action: "institution.assign",
        entityType: "Registration",
        entityId: registration.id,
        before: { schoolCode: plan.previousCode, schoolName: plan.previousName },
        after: { schoolCode: plan.toCode, schoolName: plan.toName },
        reason: plan.reason,
      },
    });
  });
  return {
    ok: true,
    unchanged: false,
    message: `Đã gắn ${plan.toCode} — ${plan.toName}. Hồ sơ gốc được giữ nguyên.`,
  };
}
