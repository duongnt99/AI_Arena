import { resolveGoogleSheetsConfig } from "@/server/integrations/google-sheets/config";
import { CALIBRATION_SHEET_TAB_NAME } from "@/server/services/audition-calibration-sheets-export-service";
import { fetchGoogleSheetsAccessToken } from "@/server/integrations/google-sheets/client";

async function main() {
  const resolved = resolveGoogleSheetsConfig();
  if (!resolved.ok) {
    throw new Error(`Missing config: ${resolved.missing.join(", ")}`);
  }
  const token = await fetchGoogleSheetsAccessToken(resolved.config);
  const range = encodeURIComponent(`${CALIBRATION_SHEET_TAB_NAME}!A1:ZZ3`);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${resolved.config.spreadsheetId}/values/${range}`;
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    throw new Error(await response.text());
  }
  const json = (await response.json()) as { values?: string[][] };
  const values = json.values ?? [];
  const header = values[0] ?? [];
  console.log(
    JSON.stringify({
      headerColumns: header.length,
      dataRows: Math.max(0, values.length - 1),
      headerPreview: header.slice(0, 6),
      lastHeaderCells: header.slice(-3),
    }),
  );
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
