export const VNU_MEMBER_SCHOOLS = [
  { code: "QHX", name: "Trường Đại học Khoa học Xã hội và Nhân văn" },
  { code: "QHT", name: "Trường Đại học Khoa học Tự nhiên" },
  { code: "QHF", name: "Trường Đại học Ngoại ngữ" },
  { code: "QHI", name: "Trường Đại học Công nghệ" },
  { code: "QHE", name: "Trường Đại học Kinh tế" },
  { code: "QHS", name: "Trường Đại học Giáo dục" },
  { code: "QHY", name: "Trường Đại học Y Dược" },
  { code: "QHL", name: "Trường Đại học Luật" },
  { code: "VJU", name: "Trường Đại học Việt Nhật" },
  { code: "QHD", name: "Trường Quản trị và Kinh doanh" },
  { code: "QHQ", name: "Trường Quốc tế" },
  { code: "QHK", name: "Trường Khoa học liên ngành và Nghệ thuật" },
] as const;

export const VNU_MEMBER_SCHOOL_CODES = VNU_MEMBER_SCHOOLS.map((school) => school.code);

const GENERIC_VNU_LABELS = new Set([
  "vnu",
  "dhqghn",
  "dai hoc quoc gia ha noi",
  "vietnam national university",
  "vietnam national university hanoi",
  "dhqg ha noi",
  "dai hoc quoc gia hn",
  "vnu hanoi",
  "vnu hn",
  "dhqghn hanoi",
  "dai hoc quoc gia ha noi vnu",
  "vnu dai hoc quoc gia ha noi",
]);

export const INSTITUTION_NORMALIZATION_HEADERS = [
  "registration_code",
  "team_name",
  "leader_full_name",
  "leader_email",
  "leader_phone",
  "leader_current_institution",
  "leader_profile_description",
  "leader_province_or_location",
  "team_description",
  "submission_title",
  "submission_summary",
  "problem_statement",
  "target_users",
  "additional_notes",
  "raw_institution",
  "current_school_code",
  "current_school_name",
  "normalization_status",
  "normalization_reason",
  "normalized_school_code",
  "normalized_school_name",
  "btc_note",
] as const;

export type CatalogSchool = {
  id: string;
  code: string;
  name: string;
};

export type InstitutionNormalizationSubject = {
  institutionId?: string | null;
  institutionCode?: string | null;
  institutionName?: string | null;
  rawInstitution?: string | null;
  customInstitutionName?: string | null;
};

export type InstitutionNormalizationClass = {
  needsNormalization: boolean;
  status: "canonical" | "generic_vnu" | "unstandardized";
  reason: string;
  currentSchoolCode: string;
  currentSchoolName: string;
  rawInstitution: string;
  relatedToVnu: boolean;
};

export type NormalizationExportRow = {
  registrationCode: string;
  teamName: string;
  leaderFullName: string;
  leaderEmail: string;
  leaderPhone: string;
  leaderCurrentInstitution: string;
  leaderProfileDescription: string;
  leaderProvinceOrLocation: string;
  teamDescription: string;
  submissionTitle: string;
  submissionSummary: string;
  problemStatement: string;
  targetUsers: string;
  additionalNotes: string;
  rawInstitution: string;
  currentSchoolCode: string;
  currentSchoolName: string;
  normalizationStatus: "generic_vnu" | "unstandardized";
  normalizationReason: string;
  normalizedSchoolCode: string;
  normalizedSchoolName: string;
  btcNote: string;
};

export type NormalizationImportInput = {
  rowNumber: number;
  registrationCode: string;
  normalizedSchoolCode: string;
  btcNote: string;
};

export type NormalizationRegistration = {
  registrationId: string;
  registrationCode: string;
  teamName: string;
  leaderUserId: string;
  currentInstitutionId: string | null;
  currentSchoolCode: string | null;
  currentSchoolName: string | null;
  rawInstitution: string;
  fromLabel: string;
  hasProfile: boolean;
};

export type NormalizationChange = {
  registrationId: string;
  registrationCode: string;
  teamName: string;
  leaderUserId: string;
  fromLabel: string;
  rawInstitution: string;
  previousCode: string | null;
  previousName: string | null;
  toInstitutionId: string;
  toCode: string;
  toName: string;
  btcNote: string;
};

export type UnstandardizedTeamRow = {
  registrationId: string;
  code: string;
  teamName: string;
  currentLabel: string;
  status: "generic_vnu" | "unstandardized";
  reason: string;
};

export type NormalizationPlan = {
  ok: boolean;
  issues: Array<{ rowNumber: number; message: string }>;
  changes: NormalizationChange[];
  unchanged: number;
};

export function foldInstitutionLabel(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\u00a0/g, " ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function isGenericVnuCode(code: string | null | undefined): boolean {
  return (code ?? "").trim().toUpperCase() === "VNU";
}

export function isGenericVnuLabel(value: string | null | undefined): boolean {
  const folded = foldInstitutionLabel(value ?? "");
  if (!folded) return false;
  return GENERIC_VNU_LABELS.has(folded);
}

export function isSelectableInstitution(code: string, name: string): boolean {
  if (isGenericVnuCode(code) || isGenericVnuLabel(code) || isGenericVnuLabel(name)) return false;
  return true;
}

export function filterSelectableInstitutions<T extends { code: string; name: string }>(institutions: T[]): T[] {
  return institutions.filter((institution) => isSelectableInstitution(institution.code, institution.name));
}

export function vnuMemberOptions(catalog: CatalogSchool[]): CatalogSchool[] {
  const byCode = new Map(catalog.map((school) => [school.code.toUpperCase(), school]));
  return VNU_MEMBER_SCHOOLS.flatMap((member) => {
    const school = byCode.get(member.code);
    if (!school || !isSelectableInstitution(school.code, school.name)) return [];
    return [school];
  });
}

export function schoolsToCreate(existingCodes: string[]): Array<{ code: string; name: string }> {
  const existing = new Set(existingCodes.map((code) => code.toUpperCase()));
  return VNU_MEMBER_SCHOOLS.filter((school) => !existing.has(school.code)).map((school) => ({
    code: school.code,
    name: school.name,
  }));
}

export function classifyInstitutionNormalization(
  subject: InstitutionNormalizationSubject,
): InstitutionNormalizationClass {
  const rawInstitution = (subject.rawInstitution ?? "").trim();
  const custom = (subject.customInstitutionName ?? "").trim();
  const code = (subject.institutionCode ?? "").trim().toUpperCase();
  const name = (subject.institutionName ?? "").trim();
  const rawForMatch = custom || rawInstitution;
  const genericCanonical = Boolean(subject.institutionId) && (isGenericVnuCode(code) || isGenericVnuLabel(name));
  const genericRaw = isGenericVnuLabel(rawForMatch) || isGenericVnuCode(rawForMatch);

  if (subject.institutionId && code && !genericCanonical) {
    return {
      needsNormalization: false,
      status: "canonical",
      reason: "",
      currentSchoolCode: code,
      currentSchoolName: name,
      rawInstitution: rawInstitution || custom,
      relatedToVnu: genericRaw,
    };
  }

  if (genericCanonical || genericRaw) {
    return {
      needsNormalization: true,
      status: "generic_vnu",
      reason: "VNU/ĐHQGHN chung chung, chưa chọn trường thành viên",
      currentSchoolCode: genericCanonical ? code : "",
      currentSchoolName: genericCanonical ? name : "",
      rawInstitution: rawInstitution || custom || name,
      relatedToVnu: true,
    };
  }

  return {
    needsNormalization: true,
    status: "unstandardized",
    reason: rawForMatch ? "Chưa map vào trường chuẩn trong danh mục" : "Chưa có trường/đơn vị",
    currentSchoolCode: "",
    currentSchoolName: "",
    rawInstitution: rawInstitution || custom,
    relatedToVnu: false,
  };
}

export function clipNormalizationText(value: string | null | undefined, max = 500): string {
  const text = (value ?? "").replace(/\s+/g, " ").trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

export function normalizationExportRecord(
  row: Omit<NormalizationExportRow, "normalizedSchoolCode" | "normalizedSchoolName" | "btcNote">,
): NormalizationExportRow {
  return {
    ...row,
    leaderProfileDescription: clipNormalizationText(row.leaderProfileDescription),
    teamDescription: clipNormalizationText(row.teamDescription),
    submissionSummary: clipNormalizationText(row.submissionSummary),
    problemStatement: clipNormalizationText(row.problemStatement),
    targetUsers: clipNormalizationText(row.targetUsers),
    additionalNotes: clipNormalizationText(row.additionalNotes),
    normalizedSchoolCode: "",
    normalizedSchoolName: "",
    btcNote: "",
  };
}

export function resolveCanonicalSchool(code: string, catalog: CatalogSchool[]): CatalogSchool | null {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const school = catalog.find((item) => item.code.toUpperCase() === normalized);
  if (!school || !isSelectableInstitution(school.code, school.name)) return null;
  return school;
}

export function planInstitutionNormalization(
  rows: NormalizationImportInput[],
  registrations: NormalizationRegistration[],
  catalog: CatalogSchool[],
): NormalizationPlan {
  const issues: NormalizationPlan["issues"] = [];
  const byCode = new Map(registrations.map((item) => [item.registrationCode.trim().toUpperCase(), item]));
  const seen = new Set<string>();
  const changes: NormalizationChange[] = [];
  let unchanged = 0;

  for (const row of rows) {
    const registrationCode = row.registrationCode.trim();
    const schoolCode = row.normalizedSchoolCode.trim();
    if (!registrationCode && !schoolCode && !row.btcNote.trim()) continue;
    if (!registrationCode) {
      issues.push({ rowNumber: row.rowNumber, message: "Thiếu registration_code." });
      continue;
    }
    const key = registrationCode.toUpperCase();
    if (seen.has(key)) {
      issues.push({ rowNumber: row.rowNumber, message: `registration_code ${registrationCode} bị lặp.` });
      continue;
    }
    seen.add(key);
    const registration = byCode.get(key);
    if (!registration) {
      issues.push({ rowNumber: row.rowNumber, message: `Không tìm thấy hồ sơ ${registrationCode}.` });
      continue;
    }
    if (!schoolCode) {
      unchanged += 1;
      continue;
    }
    if (!registration.hasProfile) {
      issues.push({ rowNumber: row.rowNumber, message: `Hồ sơ ${registrationCode} chưa có profile nhóm trưởng.` });
      continue;
    }
    const school = resolveCanonicalSchool(schoolCode, catalog);
    if (!school) {
      issues.push({
        rowNumber: row.rowNumber,
        message: `Mã trường ${schoolCode} không có trong danh mục chuẩn hoặc là mã VNU/ĐHQGHN chung.`,
      });
      continue;
    }
    if (registration.currentInstitutionId === school.id) {
      unchanged += 1;
      continue;
    }
    changes.push({
      registrationId: registration.registrationId,
      registrationCode: registration.registrationCode,
      teamName: registration.teamName,
      leaderUserId: registration.leaderUserId,
      fromLabel: registration.fromLabel,
      rawInstitution: registration.rawInstitution,
      previousCode: registration.currentSchoolCode,
      previousName: registration.currentSchoolName,
      toInstitutionId: school.id,
      toCode: school.code,
      toName: school.name,
      btcNote: row.btcNote.trim(),
    });
  }

  if (issues.length > 0) {
    return { ok: false, issues, changes: [], unchanged: 0 };
  }
  return { ok: true, issues, changes, unchanged };
}

export function shouldExportForNormalization(
  classification: InstitutionNormalizationClass,
): classification is InstitutionNormalizationClass & { status: "generic_vnu" | "unstandardized" } {
  return classification.needsNormalization && classification.status !== "canonical";
}

export type ManualInstitutionAssignmentInput = {
  hasProfile: boolean;
  currentInstitutionId: string | null;
  currentSchoolCode: string | null;
  currentSchoolName: string | null;
  rawInstitution: string;
  school: CatalogSchool | null;
  reason: string;
};

export type ManualInstitutionAssignmentPlan =
  | { ok: true; unchanged: true }
  | {
      ok: true;
      unchanged: false;
      institutionId: string;
      toCode: string;
      toName: string;
      previousCode: string | null;
      previousName: string | null;
      rawInstitution: string;
      reason: string;
    }
  | { ok: false; message: string };

export function planManualInstitutionAssignment(
  input: ManualInstitutionAssignmentInput,
): ManualInstitutionAssignmentPlan {
  const reason = input.reason.trim();
  if (!reason) return { ok: false, message: "Nhập lý do đổi trường." };
  if (!input.hasProfile) return { ok: false, message: "Hồ sơ nhóm trưởng chưa có profile." };
  if (!input.school || !isSelectableInstitution(input.school.code, input.school.name)) {
    return { ok: false, message: "Chọn trường trong danh mục. Không dùng VNU/ĐHQGHN chung." };
  }
  if (input.currentInstitutionId && input.currentInstitutionId === input.school.id) {
    return { ok: true, unchanged: true };
  }
  return {
    ok: true,
    unchanged: false,
    institutionId: input.school.id,
    toCode: input.school.code,
    toName: input.school.name,
    previousCode: input.currentSchoolCode,
    previousName: input.currentSchoolName,
    rawInstitution: input.rawInstitution,
    reason,
  };
}

export function manualInstitutionWrite(plan: {
  institutionId: string;
}): { institutionId: string } {
  return { institutionId: plan.institutionId };
}

export function canonicalInstitutionUpdate(change: NormalizationChange): { institutionId: string } {
  return { institutionId: change.toInstitutionId };
}
