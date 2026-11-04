import { REGISTRATION_TRANSITIONS } from "@/server/domain/status-transitions";

export const INDIVIDUAL_POST_SUBMIT_STATUSES = new Set([
  "SUBMITTED",
  "UNDER_REVIEW",
  "INELIGIBLE",
  "ELIGIBLE",
  "SELECTED",
  "NOT_SELECTED",
  "LOCKED",
]);

export function shouldMoveIndividualToNeedsUpdateAfterConversion(status: string): boolean {
  if (status === "NEEDS_UPDATE") return false;
  if (INDIVIDUAL_POST_SUBMIT_STATUSES.has(status)) {
    return REGISTRATION_TRANSITIONS[status]?.includes("NEEDS_UPDATE") ?? false;
  }
  return false;
}

export function canAdminConvertIndividualRegistration(params: {
  type: string;
}): { ok: boolean; reason?: string } {
  if (params.type !== "INDIVIDUAL") {
    return { ok: false, reason: "Hồ sơ không phải đăng ký cá nhân cũ." };
  }
  return { ok: true };
}

export type IndividualRegistrationStructure = {
  hasTeam: boolean;
  hasTeamMember: boolean;
  hasRegistrationSeat: boolean;
  submissionCount: number;
};
