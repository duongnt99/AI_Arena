import {
  defaultTeamSizeSettings,
  teamSizeRequirementShortLabel,
  type TeamSizeSettings,
} from "@/config/team-size";
import { canEditRegistration } from "@/server/domain/registration-rules";

export type { TeamSizeSettings };

export const ROSTER_EDITABLE_STATUSES = ["DRAFT", "NEEDS_UPDATE"] as const;

export function canEditTeamRoster(params: {
  status: string;
  allowEditAfterSubmit: boolean;
}): { ok: boolean; message?: string } {
  if (
    canEditRegistration({
      status: params.status,
      allowEditAfterSubmit: params.allowEditAfterSubmit,
    })
  ) {
    return { ok: true };
  }
  return {
    ok: false,
    message: "Hồ sơ đã nộp. Danh sách thành viên hiện chỉ xem, không chỉnh sửa.",
  };
}

export function teamSizeRequirementLabel(settings: TeamSizeSettings = defaultTeamSizeSettings()): string {
  return teamSizeRequirementShortLabel(settings);
}

export function teamSizeCountLabel(acceptedCount: number, settings: TeamSizeSettings = defaultTeamSizeSettings()): string {
  return `${acceptedCount} / ${settings.maxSize} thành viên`;
}
