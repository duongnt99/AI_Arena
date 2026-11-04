import type { SchoolStatisticsRow } from "@/server/domain/school-statistics-aggregate";

export function splitSchoolStatisticsInstitutions(rows: SchoolStatisticsRow[]) {
  const canonical: SchoolStatisticsRow[] = [];
  const custom: SchoolStatisticsRow[] = [];
  for (const row of rows) {
    if (row.isCustom) {
      custom.push(row);
    } else if (row.code) {
      canonical.push(row);
    } else {
      custom.push(row);
    }
  }
  return { canonical, custom };
}
