import {
  AUDITION_MANUAL_TIE_LABEL,
  AUDITION_SCORE_GAP_LABEL,
  AUDITION_TOP_BAND_LABEL,
} from "@/server/domain/audition-ranking";
/** Keep in sync with INSTITUTION_LOCALITY_UNKNOWN in institution-locality.ts (client-safe copy). */
const INSTITUTION_LOCALITY_UNKNOWN_LABEL = "Chưa xác định";
import type { AuditionRankingAdminRow } from "@/server/services/audition-admin-insights-service";

export type AuditionRankingQueueFilter = "" | "gap" | "band" | "tie";

export type AuditionRankingListFilters = {
  q?: string;
  institution?: string;
  province?: string;
  queue?: AuditionRankingQueueFilter;
};

export function auditionReviewScreeningLabel(row: {
  needsScoreReview: boolean;
  inTopReviewBand: boolean;
  needsManualTieDecision: boolean;
}): string {
  const parts: string[] = [];
  if (row.needsScoreReview) parts.push(AUDITION_SCORE_GAP_LABEL);
  if (row.inTopReviewBand) parts.push(AUDITION_TOP_BAND_LABEL);
  if (row.needsManualTieDecision) parts.push(AUDITION_MANUAL_TIE_LABEL);
  return parts.length > 0 ? parts.join("; ") : "—";
}

export function finalistSelectionStatusLabel(registrationStatus: string): string {
  if (registrationStatus === "SELECTED") return "Đã chọn vào chung kết";
  return "Chưa chọn";
}

function matchesQueue(row: AuditionRankingAdminRow, queue: AuditionRankingQueueFilter): boolean {
  if (!queue) return true;
  if (queue === "gap") return row.needsScoreReview;
  if (queue === "band") return row.inTopReviewBand;
  if (queue === "tie") return row.needsManualTieDecision;
  return true;
}

export function filterAuditionRankingRows(
  rows: AuditionRankingAdminRow[],
  filters: AuditionRankingListFilters,
): AuditionRankingAdminRow[] {
  const q = filters.q?.trim().toLowerCase() ?? "";
  const institution = filters.institution?.trim() ?? "";
  const province = filters.province?.trim() ?? "";
  const queue = filters.queue ?? "";

  return rows.filter((row) => {
    if (!matchesQueue(row, queue)) return false;
    if (institution && row.team.institution !== institution) return false;
    if (province && row.team.institutionProvinceOrCity !== province) return false;
    if (!q) return true;
    const haystack = [
      row.code,
      row.team.teamName,
      row.team.institution,
      row.team.institutionProvinceOrCity,
      row.team.submissionTitle,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function collectAuditionRankingFilterOptions(rows: AuditionRankingAdminRow[]): {
  institutions: string[];
  provinces: string[];
} {
  const institutions = new Set<string>();
  const provinces = new Set<string>();
  for (const row of rows) {
    if (row.team.institution) institutions.add(row.team.institution);
    const locality = row.team.institutionProvinceOrCity;
    if (locality && locality !== INSTITUTION_LOCALITY_UNKNOWN_LABEL) provinces.add(locality);
  }
  return {
    institutions: [...institutions].sort((a, b) => a.localeCompare(b, "vi")),
    provinces: [...provinces].sort((a, b) => a.localeCompare(b, "vi")),
  };
}

export function buildAuditionRankingExportQuery(filters: AuditionRankingListFilters): string {
  const params = new URLSearchParams();
  const q = filters.q?.trim();
  if (q) params.set("q", q);
  if (filters.institution?.trim()) params.set("institution", filters.institution.trim());
  if (filters.province?.trim()) params.set("province", filters.province.trim());
  if (filters.queue) params.set("queue", filters.queue);
  const serialized = params.toString();
  return serialized ? `?${serialized}` : "";
}
