import {
  defaultTeamSizeSettings,
  type TeamSizeSettings,
  teamSubmitBelowMinimumMessage,
} from "@/config/team-size";
import { countAcceptedTeamMembers } from "@/server/domain/team-rules";

export type RegistrationTeamRosterInfo = {
  isTeamRegistration: boolean;
  acceptedMemberCount: number;
  pendingInvitationCount: number;
  minSize: number;
  maxSize: number;
  meetsMinimumForSubmit: boolean;
  meetsMaximumForSubmit: boolean;
  membersShortOfMinimum: number;
  memberCountLabel: string;
  shortageBadge: string | null;
  soloTeamWarning: string | null;
  pendingInviteHelper: string | null;
};

type TeamLike = {
  members: Array<{ status: string }>;
};

export function getRegistrationTeamRosterInfo(params: {
  type: string;
  team: TeamLike | null;
  pendingInvitationCount?: number;
  settings?: TeamSizeSettings;
}): RegistrationTeamRosterInfo {
  const settings = params.settings ?? defaultTeamSizeSettings();
  const isTeamRegistration = params.type === "TEAM" && params.team !== null;
  const acceptedMemberCount = isTeamRegistration ? countAcceptedTeamMembers(params.team!.members) : 0;
  const pendingInvitationCount = params.pendingInvitationCount ?? 0;
  const meetsMinimumForSubmit = !isTeamRegistration || acceptedMemberCount >= settings.minSize;
  const meetsMaximumForSubmit = !isTeamRegistration || acceptedMemberCount <= settings.maxSize;
  const membersShortOfMinimum = isTeamRegistration
    ? Math.max(0, settings.minSize - acceptedMemberCount)
    : 0;

  const memberCountLabel = isTeamRegistration
    ? `${acceptedMemberCount} / ${settings.maxSize} thành viên`
    : "";

  const shortageBadge =
    isTeamRegistration && membersShortOfMinimum > 0 ? `Thiếu ${membersShortOfMinimum}` : null;

  const soloTeamWarning =
    isTeamRegistration && acceptedMemberCount < settings.minSize
      ? `Đội của bạn hiện có ${String(acceptedMemberCount).padStart(2, "0")} thành viên. Vui lòng bổ sung ít nhất ${String(membersShortOfMinimum).padStart(2, "0")} thành viên trước khi nộp hồ sơ.`
      : null;

  const pendingInviteHelper =
    isTeamRegistration && pendingInvitationCount > 0
      ? "Lời mời đang chờ xác nhận chưa được tính là thành viên chính thức."
      : null;

  return {
    isTeamRegistration,
    acceptedMemberCount,
    pendingInvitationCount,
    minSize: settings.minSize,
    maxSize: settings.maxSize,
    meetsMinimumForSubmit,
    meetsMaximumForSubmit,
    membersShortOfMinimum,
    memberCountLabel,
    shortageBadge,
    soloTeamWarning,
    pendingInviteHelper,
  };
}

export function isSoloTeamRegistration(params: {
  type: string;
  acceptedMemberCount: number;
}): boolean {
  return params.type === "TEAM" && params.acceptedMemberCount === 1;
}

export function canBulkReopenSoloTeamForMemberUpdate(params: {
  type: string;
  acceptedMemberCount: number;
  status: string;
  transitions: Record<string, string[]>;
}): boolean {
  if (!isSoloTeamRegistration({ type: params.type, acceptedMemberCount: params.acceptedMemberCount })) {
    return false;
  }
  if (params.status === "NEEDS_UPDATE") return true;
  const allowed = params.transitions[params.status] ?? [];
  return allowed.includes("NEEDS_UPDATE");
}

export function teamRosterShortageSummary(
  roster: RegistrationTeamRosterInfo,
  settings: TeamSizeSettings = defaultTeamSizeSettings(),
): string | null {
  if (!roster.isTeamRegistration || roster.meetsMinimumForSubmit) return null;
  return `Đội hiện có ${roster.acceptedMemberCount}/${settings.minSize} thành viên tối thiểu. ${teamSubmitBelowMinimumMessage(settings)}`;
}
