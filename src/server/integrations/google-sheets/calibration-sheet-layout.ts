/** Fixed columns before/after dynamic rubric pairs in calibration comparison tab. */
export const CALIBRATION_SHEET_FIXED_PREFIX_COLUMNS = 5;
export const CALIBRATION_SHEET_FIXED_SUFFIX_COLUMNS = 8;

export function calibrationSheetColumnCount(criteriaCount: number): number {
  return (
    CALIBRATION_SHEET_FIXED_PREFIX_COLUMNS +
    criteriaCount * 2 +
    CALIBRATION_SHEET_FIXED_SUFFIX_COLUMNS
  );
}

export function buildCalibrationSheetColumnWidthsPx(criteriaCount: number): number[] {
  const columnCount = calibrationSheetColumnCount(criteriaCount);
  const widths: number[] = [90, 165, 210, 165, 210];
  for (let i = 0; i < criteriaCount * 2; i++) {
    widths.push(98);
  }
  widths.push(150, 150, 105, 150, 150, 105, 240, 155);
  if (widths.length !== columnCount) {
    throw new Error(`Calibration column width config mismatch (${widths.length} vs ${columnCount}).`);
  }
  return widths;
}

export function assertDynamicSheetValuesShape(values: string[][]): number {
  if (values.length === 0) {
    throw new Error("Sheet sync requires at least a header row.");
  }
  const columnCount = values[0].length;
  if (columnCount < 1) {
    throw new Error("Header row must include at least one column.");
  }
  for (let row = 0; row < values.length; row++) {
    if (values[row].length !== columnCount) {
      throw new Error(
        `Row ${row + 1} has ${values[row].length} columns; expected ${columnCount} (from header).`,
      );
    }
  }
  return columnCount;
}
