/** Canonical team size rules for AI Arena Viet Nam 2026 (team-only competition). */
export const MIN_TEAM_SIZE = 2;
export const MAX_TEAM_SIZE = 3;

export type TeamSizeSettings = {
  minSize: number;
  maxSize: number;
};

export function defaultTeamSizeSettings(): TeamSizeSettings {
  return { minSize: MIN_TEAM_SIZE, maxSize: MAX_TEAM_SIZE };
}

export function teamSizeRequirementShortLabel(settings: TeamSizeSettings = defaultTeamSizeSettings()): string {
  return `Đội thi gồm từ ${String(settings.minSize).padStart(2, "0")} đến ${String(settings.maxSize).padStart(2, "0")} thành viên.`;
}

export function teamSubmitBelowMinimumMessage(settings: TeamSizeSettings = defaultTeamSizeSettings()): string {
  if (settings.minSize === MIN_TEAM_SIZE) {
    return "Đội thi cần có tối thiểu 02 thành viên trước khi nộp hồ sơ.";
  }
  return `Đội thi cần có tối thiểu ${String(settings.minSize).padStart(2, "0")} thành viên trước khi nộp hồ sơ.`;
}

export function teamSubmitAboveMaximumMessage(settings: TeamSizeSettings = defaultTeamSizeSettings()): string {
  if (settings.maxSize === MAX_TEAM_SIZE) {
    return "Đội thi có tối đa 03 thành viên.";
  }
  return `Đội thi có tối đa ${String(settings.maxSize).padStart(2, "0")} thành viên.`;
}

export function teamAtMaximumCapacityMessage(settings: TeamSizeSettings = defaultTeamSizeSettings()): string {
  return `Đội đã đủ tối đa ${String(settings.maxSize).padStart(2, "0")} thành viên.`;
}

export const DEFAULT_SOLO_TEAM_NEEDS_UPDATE_MESSAGE =
  "Ban Tổ chức AI Arena Viet Nam 2026 thông báo cuộc thi được tổ chức theo hình thức thi đội, mỗi đội gồm từ 02 đến 03 thành viên. Hồ sơ đội của bạn hiện chưa đủ số lượng thành viên tối thiểu. Vui lòng đăng nhập hệ thống, bổ sung thành viên và nộp lại hồ sơ đội.";

export const DEFAULT_TEAM_PARTICIPATION_BROADCAST_SUBJECT =
  "[AI Arena Viet Nam 2026] Lưu ý về thành phần đội thi";

export const DEFAULT_TEAM_PARTICIPATION_BROADCAST_MESSAGE = `Ban Tổ chức AI Arena Viet Nam 2026 xin lưu ý: cuộc thi được tổ chức theo hình thức thi theo đội, mỗi đội gồm tối thiểu 02 và tối đa 03 thành viên.

Các đội hiện mới có 01 thành viên vui lòng bổ sung thành viên và hoàn thiện lại hồ sơ đội trên hệ thống.

Đối với các đội đã có đủ từ 02 đến 03 thành viên, vui lòng kiểm tra lại thông tin thành viên để bảo đảm chính xác và đầy đủ.

Trân trọng,
Ban Tổ chức AI Arena Viet Nam 2026`;
