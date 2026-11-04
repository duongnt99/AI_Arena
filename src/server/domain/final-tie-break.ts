import type { RubricCriterion } from "@prisma/client";

export const DEFAULT_FINAL_TIE_BREAK_CRITERION_CODE = "FEASIBILITY";

/** Resolves stable rubric criterion code used for finals tie-break #2. */
export function resolveFinalTieBreakCriterionCode(
  criteria: Pick<RubricCriterion, "code">[],
  configuredCode: string | null | undefined,
): string {
  const preferred = (configuredCode?.trim() || DEFAULT_FINAL_TIE_BREAK_CRITERION_CODE).toUpperCase();
  const codes = new Set(criteria.map((criterion) => criterion.code.toUpperCase()));
  if (codes.has(preferred)) {
    return preferred;
  }
  const configured = configuredCode?.trim();
  if (configured) {
    throw new Error(
      `Cấu hình finalTieBreakCriterionCode="${configured}" không có trong rubric chung kết đang khóa.`,
    );
  }
  throw new Error(
    `Không tìm thấy tiêu chí tie-break mặc định "${DEFAULT_FINAL_TIE_BREAK_CRITERION_CODE}" trong rubric chung kết.`,
  );
}

export function findTieBreakCriterionId(
  criteria: Array<Pick<RubricCriterion, "id" | "code">>,
  tieBreakCode: string,
): string {
  const criterion = criteria.find(
    (item) => item.code.toUpperCase() === tieBreakCode.toUpperCase(),
  );
  if (!criterion) {
    throw new Error(`Thiếu tiêu chí tie-break với code ${tieBreakCode}.`);
  }
  return criterion.id;
}
