export const SCHOOL_STATISTICS_INSTITUTION_KEY_PATTERN =
  /^(institution:[A-Z0-9._-]+|custom|unknown)$/;

export function isValidSchoolStatisticsInstitutionKey(key: string): boolean {
  return SCHOOL_STATISTICS_INSTITUTION_KEY_PATTERN.test(key);
}
