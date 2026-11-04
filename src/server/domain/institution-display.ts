import { isSelectableInstitution } from "@/server/domain/institution-normalization";
import { formatInstitutionOption } from "@/server/domain/institutions";

export type InstitutionLike = {
  code: string;
  name: string;
} | null;

export type ProfileInstitutionLike = {
  institution?: string | null;
  institutionId?: string | null;
  customInstitutionName?: string | null;
  institutionRef?: InstitutionLike;
  provinceOrCity?: string | null;
};

export const CUSTOM_INSTITUTION_BUCKET = "Khác / Chưa chuẩn hóa";

export function getProfileInstitutionDisplay(profile: ProfileInstitutionLike | null | undefined): {
  label: string;
  isNormalized: boolean;
} {
  if (!profile) {
    return { label: "—", isNormalized: false };
  }
  if (profile.institutionRef) {
    return {
      label: formatInstitutionOption(profile.institutionRef.code, profile.institutionRef.name),
      isNormalized: isSelectableInstitution(profile.institutionRef.code, profile.institutionRef.name),
    };
  }
  if (profile.customInstitutionName?.trim()) {
    return { label: profile.customInstitutionName.trim(), isNormalized: false };
  }
  if (profile.institution?.trim()) {
    return { label: profile.institution.trim(), isNormalized: false };
  }
  return { label: "—", isNormalized: false };
}

export function getInstitutionStatsKey(profile: ProfileInstitutionLike | null | undefined): {
  key: string;
  institutionId: string | null;
  code: string | null;
  label: string;
  isCustom: boolean;
} {
  if (
    profile?.institutionRef &&
    isSelectableInstitution(profile.institutionRef.code, profile.institutionRef.name)
  ) {
    return {
      key: `institution:${profile.institutionRef.code}`,
      institutionId: profile.institutionId ?? null,
      code: profile.institutionRef.code,
      label: formatInstitutionOption(profile.institutionRef.code, profile.institutionRef.name),
      isCustom: false,
    };
  }
  const custom = profile?.customInstitutionName?.trim() || profile?.institution?.trim();
  if (custom) {
    return {
      key: "custom",
      institutionId: null,
      code: null,
      label: CUSTOM_INSTITUTION_BUCKET,
      isCustom: true,
    };
  }
  return {
    key: "unknown",
    institutionId: null,
    code: null,
    label: "Chưa xác định",
    isCustom: true,
  };
}

export function teamLeaderProfile<T>(input: {
  type: string;
  ownerProfile: T | null;
  leaderUserId?: string | null;
  members?: Array<{ userId: string; profile: T | null }>;
}): T | null {
  if (input.type === "TEAM" && input.leaderUserId) {
    const leader = input.members?.find((member) => member.userId === input.leaderUserId);
    if (leader?.profile) return leader.profile;
  }
  return input.ownerProfile;
}
