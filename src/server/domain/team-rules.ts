import {
  teamAtMaximumCapacityMessage,
  teamSubmitAboveMaximumMessage,
  teamSubmitBelowMinimumMessage,
  type TeamSizeSettings,
} from "@/config/team-size";

export type { TeamSizeSettings };

export function countAcceptedTeamMembers(members: Array<{ status: string }>): number {
  return members.filter((member) => member.status === "ACCEPTED").length;
}

export function validateTeamSize(params: {
  acceptedMemberCount: number;
  minSize: number;
  maxSize: number;
}): { ok: boolean; message?: string } {
  if (params.minSize > params.maxSize) {
    return { ok: false, message: "Cấu hình sĩ số đội không hợp lệ." };
  }
  const settings = { minSize: params.minSize, maxSize: params.maxSize };
  if (params.acceptedMemberCount < params.minSize) {
    return { ok: false, message: teamSubmitBelowMinimumMessage(settings) };
  }
  if (params.acceptedMemberCount > params.maxSize) {
    return { ok: false, message: teamSubmitAboveMaximumMessage(settings) };
  }
  return { ok: true };
}

export function canAddTeamMember(params: {
  acceptedMemberCount: number;
  pendingInvitationCount: number;
  settings: TeamSizeSettings;
}): { ok: boolean; message?: string } {
  const occupied = params.acceptedMemberCount + params.pendingInvitationCount;
  if (occupied >= params.settings.maxSize) {
    return { ok: false, message: teamAtMaximumCapacityMessage(params.settings) };
  }
  if (params.acceptedMemberCount >= params.settings.maxSize) {
    return { ok: false, message: teamAtMaximumCapacityMessage(params.settings) };
  }
  return { ok: true };
}

export function canInviteMember(params: {
  allowTeamInvitations: boolean;
  teamLocked: boolean;
}): { ok: boolean; message?: string } {
  if (params.teamLocked) {
    return { ok: false, message: "Đội đã khóa. Chỉ quản trị viên mới được thay đổi thành viên." };
  }
  if (!params.allowTeamInvitations) {
    return { ok: false, message: "Ban Tổ chức chưa cho phép mời thành viên đội." };
  }
  return { ok: true };
}
