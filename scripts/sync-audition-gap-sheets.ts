import { runProductionAuditionGapSheetsSync } from "@/server/services/audition-score-gap-export-service";

async function main() {
  const result = await runProductionAuditionGapSheetsSync();
  console.log(
    JSON.stringify({
      ok: true,
      rowCount: result.rowCount,
      sheetName: result.sheetName,
      spreadsheetId: result.spreadsheetId,
      updatedAtLabel: result.updatedAtLabel,
      clearedBelowRow: result.clearedBelowRow,
    }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
