import type { RegistrationType } from "@/server/domain/registration-rules";
import { teamSizeRequirementShortLabel } from "@/config/team-size";

/** AI Arena Viet Nam 2026: new registrations must be TEAM only (enum kept for legacy rows). */
export const ALLOWED_NEW_REGISTRATION_TYPE: RegistrationType = "TEAM";

export function isNewRegistrationTypePermitted(type: RegistrationType): boolean {
  return type === ALLOWED_NEW_REGISTRATION_TYPE;
}

export const TEAM_ONLY_REGISTRATION_MESSAGE =
  "Cuộc thi được tổ chức theo đội, mỗi đội gồm từ 02 đến 03 thành viên.";

export const LEGACY_INDIVIDUAL_REGISTRATION_BLOCKED_MESSAGE =
  "Hồ sơ đăng ký cá nhân không còn được chấp nhận. Vui lòng chờ Ban Tổ chức chuyển hồ sơ sang đăng ký đội hoặc kiểm tra thông báo trên hệ thống.";

export const DEFAULT_LEGACY_INDIVIDUAL_CONVERSION_MESSAGE = `Ban Tổ chức AI Arena Viet Nam 2026 xin thông báo cuộc thi được tổ chức theo hình thức thi theo đội, mỗi đội gồm tối thiểu 02 và tối đa 03 thành viên.

Hồ sơ của bạn trước đây được đăng ký theo hình thức cá nhân. Vui lòng đăng nhập hệ thống, bổ sung ít nhất 01 thành viên vào đội và hoàn thiện lại hồ sơ đội theo yêu cầu.

Trân trọng,
Ban Tổ chức AI Arena Viet Nam 2026`;

export function participantRegistrationIntro(): string {
  return TEAM_ONLY_REGISTRATION_MESSAGE;
}

export function teamOnlyRegistrationModeHint(): string {
  return `${TEAM_ONLY_REGISTRATION_MESSAGE} ${teamSizeRequirementShortLabel()}`;
}
