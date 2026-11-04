import {
  CUSTOM_INSTITUTION_FIELD_LABEL,
  INSTITUTION_FIELD_LABEL,
  PARTICIPANT_PROFILE_TEXT_FIELDS,
} from "@/config/participant-profile-fields";

export const FIELD_LIMITS = {
  PROBLEM_TITLE: 200,
  PROBLEM_PROMPT: 8000,
  CHALLENGE_NOTES: 2000,
  AUDIT_REASON: 500,
  MATCH_CODE: 64,
  PROFILE_FULL_NAME: 120,
  PROFILE_PHONE: 20,
  PROFILE_INSTITUTION: 200,
  PROFILE_FACULTY: 200,
  PROFILE_MAJOR: 120,
  PROFILE_STUDENT_ID: 32,
  PROFILE_ACADEMIC_YEAR: 20,
  PROFILE_PROVINCE: 100,
  PROFILE_SHORT_BIO: 500,
  CUSTOM_INSTITUTION_NAME: 200,
} as const;

export type ProfileInput = {
  fullName: string;
  phoneNumber?: string;
  institution?: string;
  institutionId?: string | null;
  customInstitutionName?: string | null;
  facultyOrDepartment?: string;
  major?: string;
  studentId?: string;
  academicYear?: string;
  provinceOrCity?: string;
  shortBio?: string;
};

function limitProfileText(value: string, max: number, label: string, required = false) {
  const trimmed = value.trim();
  if (!trimmed) {
    if (required) throw new Error(`${label} không được để trống.`);
    return "";
  }
  if (trimmed.length > max) {
    throw new Error(`${label} tối đa ${max} ký tự.`);
  }
  return trimmed;
}

export function normalizeProfileData(data: ProfileInput): ProfileInput {
  const normalized: ProfileInput = {
    fullName: limitProfileText(data.fullName, FIELD_LIMITS.PROFILE_FULL_NAME, "Họ và tên", true),
    phoneNumber: limitProfileText(
      data.phoneNumber ?? "",
      FIELD_LIMITS.PROFILE_PHONE,
      PARTICIPANT_PROFILE_TEXT_FIELDS[1].label,
      true,
    ),
    facultyOrDepartment: limitProfileText(
      data.facultyOrDepartment ?? "",
      FIELD_LIMITS.PROFILE_FACULTY,
      PARTICIPANT_PROFILE_TEXT_FIELDS[2].label,
      true,
    ),
    major: limitProfileText(
      data.major ?? "",
      FIELD_LIMITS.PROFILE_MAJOR,
      PARTICIPANT_PROFILE_TEXT_FIELDS[3].label,
      true,
    ),
    studentId: limitProfileText(
      data.studentId ?? "",
      FIELD_LIMITS.PROFILE_STUDENT_ID,
      PARTICIPANT_PROFILE_TEXT_FIELDS[4].label,
      true,
    ),
    academicYear: limitProfileText(
      data.academicYear ?? "",
      FIELD_LIMITS.PROFILE_ACADEMIC_YEAR,
      PARTICIPANT_PROFILE_TEXT_FIELDS[5].label,
      true,
    ),
    provinceOrCity: limitProfileText(
      data.provinceOrCity ?? "",
      FIELD_LIMITS.PROFILE_PROVINCE,
      PARTICIPANT_PROFILE_TEXT_FIELDS[6].label,
      true,
    ),
    shortBio: limitProfileText(
      data.shortBio ?? "",
      FIELD_LIMITS.PROFILE_SHORT_BIO,
      PARTICIPANT_PROFILE_TEXT_FIELDS[7].label,
      true,
    ),
    institutionId: data.institutionId?.trim() || null,
    customInstitutionName: data.customInstitutionName
      ? limitProfileText(
          data.customInstitutionName,
          FIELD_LIMITS.CUSTOM_INSTITUTION_NAME,
          CUSTOM_INSTITUTION_FIELD_LABEL,
          true,
        )
      : null,
    institution: data.institution?.trim() ?? "",
  };

  const hasInstitutionId = Boolean(normalized.institutionId);
  const hasCustomInstitution = Boolean(normalized.customInstitutionName);
  const hasLegacyInstitution = Boolean(normalized.institution);

  if (!hasInstitutionId && !hasCustomInstitution && !hasLegacyInstitution) {
    throw new Error(`${INSTITUTION_FIELD_LABEL} không được để trống.`);
  }

  if (hasInstitutionId && hasCustomInstitution) {
    throw new Error("Chỉ chọn một trong hai: trường trong danh mục hoặc tên trường tự nhập.");
  }

  return normalized;
}

export function normalizeAuditReason(reason: string) {
  const trimmed = reason.trim();
  if (trimmed.length < 3) throw new Error("Cần ghi lý do (audit).");
  if (trimmed.length > FIELD_LIMITS.AUDIT_REASON) {
    throw new Error(`Lý do tối đa ${FIELD_LIMITS.AUDIT_REASON} ký tự.`);
  }
  return trimmed;
}

export function normalizeChallengeNotes(notes: string) {
  const trimmed = notes.trim();
  if (trimmed.length > FIELD_LIMITS.CHALLENGE_NOTES) {
    throw new Error(`Ghi chú tối đa ${FIELD_LIMITS.CHALLENGE_NOTES} ký tự.`);
  }
  return trimmed;
}
