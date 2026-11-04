/**
 * Registrations counted in admin school statistics.
 *
 * Dashboard thống kê số trường/đội/thành viên đã đăng ký (đã nộp hoặc đã qua giai đoạn đăng ký),
 * không phải chỉ số đội còn active trong bracket.
 */
export const STATISTICS_REGISTRATION_STATUSES = [
  "SUBMITTED",
  "NEEDS_UPDATE",
  "ELIGIBLE",
  "INELIGIBLE",
  "UNDER_REVIEW",
  "SELECTED",
  "NOT_SELECTED",
  "LOCKED",
] as const;

export type StatisticsRegistrationStatus = (typeof STATISTICS_REGISTRATION_STATUSES)[number];

export function isRegistrationCountedInStatistics(status: string): boolean {
  return (STATISTICS_REGISTRATION_STATUSES as readonly string[]).includes(status);
}
