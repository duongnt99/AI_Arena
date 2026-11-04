import { getProductionCompetition } from "@/server/services/competition-service";
import { syncAuditionCalibrationComparisonToGoogleSheets } from "@/server/services/audition-calibration-sheets-export-service";

async function main() {
  const sharingAck = process.env.CALIBRATION_SHEETS_SHARING_ACK?.trim() ?? "";
  const competition = await getProductionCompetition();
  if (!competition) {
    throw new Error("No production competition.");
  }
  const result = await syncAuditionCalibrationComparisonToGoogleSheets({
    competitionId: competition.id,
    sharingAck,
  });
  if (!result.ok) {
    throw new Error(`Sheets config missing: ${result.missing.join(", ")}`);
  }
  console.log(
    JSON.stringify({
      ok: true,
      rowCount: result.rowCount,
      sheetName: result.sheetName,
      spreadsheetId: result.spreadsheetId,
      updatedRange: result.updatedRange,
      clearedBelowRow: result.clearedBelowRow,
    }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
