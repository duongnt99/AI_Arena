import { AUDITION_GAP_SHARE_HEADERS } from "@/server/domain/audition-score-gap-share";

/** Column widths for audition gap share tab (pixels). A–I */
export const AUDITION_GAP_SHEET_COLUMN_WIDTHS_PX = [70, 175, 190, 260, 190, 260, 210, 320, 190] as const;

export const AUDITION_GAP_SHEET_COLUMN_COUNT = AUDITION_GAP_SHARE_HEADERS.length;

export function assertAuditionGapSheetValuesShape(values: string[][]): void {
  if (values.length === 0) {
    throw new Error("Gap sheet sync requires at least a header row.");
  }
  const header = values[0];
  if (header.length !== AUDITION_GAP_SHEET_COLUMN_COUNT) {
    throw new Error(
      `Expected ${AUDITION_GAP_SHEET_COLUMN_COUNT} columns, got ${header.length} in header row.`,
    );
  }
  for (let i = 0; i < AUDITION_GAP_SHARE_HEADERS.length; i++) {
    if (header[i] !== AUDITION_GAP_SHARE_HEADERS[i]) {
      throw new Error(`Header column ${i + 1} mismatch for gap sheet sync.`);
    }
  }
  for (let row = 1; row < values.length; row++) {
    if (values[row].length !== AUDITION_GAP_SHEET_COLUMN_COUNT) {
      throw new Error(`Row ${row + 1} has ${values[row].length} columns; expected ${AUDITION_GAP_SHEET_COLUMN_COUNT}.`);
    }
  }
  if (AUDITION_GAP_SHEET_COLUMN_WIDTHS_PX.length !== AUDITION_GAP_SHEET_COLUMN_COUNT) {
    throw new Error("Column width config does not match header count.");
  }
}
