import {
  INSTITUTION_FIELD_LABEL,
  PARTICIPANT_PROFILE_TEXT_FIELDS,
  type ParticipantProfileFieldKey,
} from "@/config/participant-profile-fields";
import {
  getProfileInstitutionDisplay,
  type InstitutionLike,
  type ProfileInstitutionLike,
} from "@/server/domain/institution-display";

export const PROFILE_VALUE_MISSING_LABEL = "Chưa cập nhật";

export type ParticipantProfileDisplayRow = {
  label: string;
  value: string;
};

export type ParticipantProfileFields = {
  fullName?: string | null;
  phoneNumber?: string | null;
  institution?: string | null;
  institutionId?: string | null;
  customInstitutionName?: string | null;
  facultyOrDepartment?: string | null;
  major?: string | null;
  studentId?: string | null;
  academicYear?: string | null;
  provinceOrCity?: string | null;
  shortBio?: string | null;
};

export type MissingParticipantProfileField = {
  key: ParticipantProfileFieldKey | "institution" | "customInstitutionName";
  label: string;
};

function hasInstitutionValue(profile: ParticipantProfileFields | null | undefined): boolean {
  if (!profile) return false;
  if (profile.institutionId?.trim()) return true;
  if (profile.customInstitutionName?.trim()) return true;
  if (profile.institution?.trim()) return true;
  return false;
}

export function getMissingParticipantProfileFields(
  profile: ParticipantProfileFields | null | undefined,
): MissingParticipantProfileField[] {
  const missing: MissingParticipantProfileField[] = [];
  if (!profile?.fullName?.trim()) {
    missing.push({ key: "fullName", label: PARTICIPANT_PROFILE_TEXT_FIELDS[0].label });
  }
  if (!profile?.phoneNumber?.trim()) {
    missing.push({ key: "phoneNumber", label: PARTICIPANT_PROFILE_TEXT_FIELDS[1].label });
  }
  if (!hasInstitutionValue(profile)) {
    missing.push({ key: "institution", label: INSTITUTION_FIELD_LABEL });
  }
  for (const field of PARTICIPANT_PROFILE_TEXT_FIELDS.slice(2)) {
    const value = profile?.[field.key];
    if (!value?.trim()) {
      missing.push({ key: field.key, label: field.label });
    }
  }
  return missing;
}

/** @deprecated Use getMissingParticipantProfileFields for structured output. */
export function missingParticipantProfileFields(profile: ParticipantProfileFields | null | undefined): string[] {
  return getMissingParticipantProfileFields(profile).map((field) => field.label.toLowerCase());
}

export function isParticipantProfileComplete(profile: ParticipantProfileFields | null | undefined): boolean {
  return getMissingParticipantProfileFields(profile).length === 0;
}

export function buildParticipantProfileDisplayRows(
  profile: (ParticipantProfileFields & ProfileInstitutionLike) | null | undefined,
  institutionRef?: InstitutionLike,
): ParticipantProfileDisplayRow[] {
  const merged = profile ? { ...profile, institutionRef: institutionRef ?? profile.institutionRef } : null;
  const institution = getProfileInstitutionDisplay(merged);
  const rows: ParticipantProfileDisplayRow[] = [
    {
      label: INSTITUTION_FIELD_LABEL,
      value: institution.label === "—" ? PROFILE_VALUE_MISSING_LABEL : institution.label,
    },
  ];
  for (const field of PARTICIPANT_PROFILE_TEXT_FIELDS) {
    const raw = merged?.[field.key];
    rows.push({
      label: field.label,
      value: raw?.trim() ? raw.trim() : PROFILE_VALUE_MISSING_LABEL,
    });
  }
  return rows;
}
