import { FIELD_LIMITS } from "@/config/field-limits";
import { canEditTeamRoster } from "@/lib/team-registration";

export const TEAM_NAME_MIN_LENGTH = 2;

export function normalizeParticipantTeamName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export function validateParticipantTeamName(raw: string): string {
  const name = normalizeParticipantTeamName(raw);
  if (!name) {
    throw new Error("Tên đội là bắt buộc.");
  }
  if (name.length < TEAM_NAME_MIN_LENGTH) {
    throw new Error(`Tên đội cần tối thiểu ${TEAM_NAME_MIN_LENGTH} ký tự.`);
  }
  if (name.length > FIELD_LIMITS.PROFILE_FULL_NAME) {
    throw new Error(`Tên đội không được vượt quá ${FIELD_LIMITS.PROFILE_FULL_NAME} ký tự.`);
  }
  if (/[<>]/.test(name)) {
    throw new Error("Tên đội không được chứa ký tự HTML.");
  }
  return name;
}

export function canLeaderUpdateTeamName(params: {
  isTeamLeader: boolean;
  status: string;
  allowEditAfterSubmit: boolean;
}): { ok: boolean; message?: string } {
  if (!params.isTeamLeader) {
    return { ok: false, message: "Chỉ nhóm trưởng mới được đổi tên đội." };
  }
  const roster = canEditTeamRoster({
    status: params.status,
    allowEditAfterSubmit: params.allowEditAfterSubmit,
  });
  if (!roster.ok) {
    return { ok: false, message: "Hồ sơ đã nộp. Tên đội hiện chỉ xem, không chỉnh sửa." };
  }
  return { ok: true };
}
