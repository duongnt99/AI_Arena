import type { GoogleSheetsConfig } from "@/server/integrations/google-sheets/config";
import {
  assertAuditionGapSheetValuesShape,
  AUDITION_GAP_SHEET_COLUMN_COUNT,
  AUDITION_GAP_SHEET_COLUMN_WIDTHS_PX,
} from "@/server/integrations/google-sheets/gap-sheet-layout";

export class GoogleSheetsApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "GoogleSheetsApiError";
    this.status = status;
  }
}

export async function fetchGoogleSheetsAccessToken(
  config: Pick<GoogleSheetsConfig, "clientId" | "clientSecret" | "refreshToken">,
) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: config.refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const json = (await response.json()) as { access_token?: string; error?: string; error_description?: string };
  if (!response.ok || !json.access_token) {
    const detail = json.error_description || json.error || `HTTP ${response.status}`;
    throw new GoogleSheetsApiError(`Google Sheets OAuth refresh failed: ${detail}`, response.status);
  }
  return json.access_token;
}

function escapeSheetName(name: string): string {
  return `'${name.replace(/'/g, "''")}'`;
}

function columnLetter(index: number): string {
  let n = index + 1;
  let label = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    label = String.fromCharCode(65 + rem) + label;
    n = Math.floor((n - 1) / 26);
  }
  return label;
}

async function listSpreadsheetTabs(accessToken: string, spreadsheetId: string) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new GoogleSheetsApiError(`Spreadsheet metadata failed: ${text.slice(0, 240)}`, response.status);
  }
  const json = (await response.json()) as {
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };
  return json.sheets ?? [];
}

async function fetchSheetId(accessToken: string, spreadsheetId: string, sheetName: string): Promise<number> {
  const sheets = await listSpreadsheetTabs(accessToken, spreadsheetId);
  const match = sheets.find((sheet) => sheet.properties?.title === sheetName);
  if (match?.properties?.sheetId == null) {
    throw new GoogleSheetsApiError(`Tab not found: ${sheetName}`, 404);
  }
  return match.properties.sheetId;
}

/** Create tab when missing (does not change sharing permissions). */
export async function ensureSpreadsheetTabExists(
  accessToken: string,
  spreadsheetId: string,
  sheetName: string,
): Promise<number> {
  const trimmed = sheetName.trim();
  const sheets = await listSpreadsheetTabs(accessToken, spreadsheetId);
  const existing = sheets.find((sheet) => sheet.properties?.title === trimmed);
  if (existing?.properties?.sheetId != null) {
    return existing.properties.sheetId;
  }
  await batchUpdateSpreadsheet(accessToken, spreadsheetId, [
    { addSheet: { properties: { title: trimmed } } },
  ]);
  return fetchSheetId(accessToken, spreadsheetId, trimmed);
}

export async function updateSpreadsheetValues(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetName: string;
  values: string[][];
}) {
  const range = `${escapeSheetName(params.sheetName.trim())}!A1`;
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}/values/${encodeURIComponent(range)}`;
  const requestUrl = `${url}?valueInputOption=RAW`;

  const response = await fetch(requestUrl, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ values: params.values }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new GoogleSheetsApiError(`Sheets values.update failed: ${text.slice(0, 240)}`, response.status);
  }
  return (await response.json()) as { updatedRange?: string; updatedRows?: number };
}

async function clearSpreadsheetRange(params: {
  accessToken: string;
  spreadsheetId: string;
  range: string;
}) {
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}/values/${encodeURIComponent(params.range)}:clear`;
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new GoogleSheetsApiError(`Sheets values.clear failed: ${text.slice(0, 240)}`, response.status);
  }
}

async function batchUpdateSpreadsheet(accessToken: string, spreadsheetId: string, requests: unknown[]) {
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ requests }),
  });
  if (!response.ok) {
    const text = await response.text();
    throw new GoogleSheetsApiError(`Sheets batchUpdate failed: ${text.slice(0, 400)}`, response.status);
  }
}

function gridRange(sheetId: number, rowCount: number, columnCount: number) {
  return {
    sheetId,
    startRowIndex: 0,
    endRowIndex: rowCount,
    startColumnIndex: 0,
    endColumnIndex: columnCount,
  };
}

async function applySpreadsheetTabPresentation(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetId: number;
  rowCount: number;
  columnCount: number;
  columnWidthsPx: readonly number[];
}) {
  if (params.columnWidthsPx.length !== params.columnCount) {
    throw new GoogleSheetsApiError(
      `columnWidthsPx length ${params.columnWidthsPx.length} does not match columnCount ${params.columnCount}`,
      400,
    );
  }

  const headerBg = { red: 30 / 255, green: 58 / 255, blue: 95 / 255 };
  const white = { red: 1, green: 1, blue: 1 };

  const columnWidthRequests = params.columnWidthsPx.map((pixelSize, index) => ({
    updateDimensionProperties: {
      range: {
        sheetId: params.sheetId,
        dimension: "COLUMNS",
        startIndex: index,
        endIndex: index + 1,
      },
      properties: { pixelSize },
      fields: "pixelSize",
    },
  }));

  const requests: unknown[] = [
    {
      updateSheetProperties: {
        properties: {
          sheetId: params.sheetId,
          gridProperties: { frozenRowCount: 1 },
        },
        fields: "gridProperties.frozenRowCount",
      },
    },
    {
      setBasicFilter: {
        filter: {
          range: gridRange(params.sheetId, params.rowCount, params.columnCount),
        },
      },
    },
    ...columnWidthRequests,
    {
      repeatCell: {
        range: {
          sheetId: params.sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: params.columnCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: headerBg,
            textFormat: { foregroundColor: white, bold: true },
            horizontalAlignment: "CENTER",
            verticalAlignment: "MIDDLE",
            wrapStrategy: "WRAP",
          },
        },
        fields:
          "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)",
      },
    },
  ];

  if (params.rowCount > 1) {
    requests.push(
      {
        repeatCell: {
          range: {
            sheetId: params.sheetId,
            startRowIndex: 1,
            endRowIndex: params.rowCount,
            startColumnIndex: 0,
            endColumnIndex: params.columnCount,
          },
          cell: {
            userEnteredFormat: {
              wrapStrategy: "WRAP",
              verticalAlignment: "TOP",
              horizontalAlignment: "LEFT",
            },
          },
          fields: "userEnteredFormat(wrapStrategy,verticalAlignment,horizontalAlignment)",
        },
      },
      {
        repeatCell: {
          range: {
            sheetId: params.sheetId,
            startRowIndex: 1,
            endRowIndex: params.rowCount,
            startColumnIndex: 0,
            endColumnIndex: 1,
          },
          cell: {
            userEnteredFormat: {
              horizontalAlignment: "CENTER",
            },
          },
          fields: "userEnteredFormat(horizontalAlignment)",
        },
      },
      {
        autoResizeDimensions: {
          dimensions: {
            sheetId: params.sheetId,
            dimension: "ROWS",
            startIndex: 1,
            endIndex: params.rowCount,
          },
        },
      },
    );
  }

  await batchUpdateSpreadsheet(params.accessToken, params.spreadsheetId, requests);
}

async function applyAuditionGapSheetPresentation(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetId: number;
  rowCount: number;
  columnCount: number;
}) {
  if (params.columnCount !== AUDITION_GAP_SHEET_COLUMN_COUNT) {
    throw new GoogleSheetsApiError(
      `Invalid columnCount ${params.columnCount}; expected ${AUDITION_GAP_SHEET_COLUMN_COUNT}`,
      400,
    );
  }
  await applySpreadsheetTabPresentation({
    ...params,
    columnWidthsPx: AUDITION_GAP_SHEET_COLUMN_WIDTHS_PX,
  });
}

export async function fetchSheetColumnWidths(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetName: string;
}): Promise<number[]> {
  const sheetId = await fetchSheetId(params.accessToken, params.spreadsheetId, params.sheetName);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${params.spreadsheetId}?fields=sheets(properties,data(columnMetadata))`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${params.accessToken}` },
  });
  if (!response.ok) {
    const text = await response.text();
    throw new GoogleSheetsApiError(`Spreadsheet grid read failed: ${text.slice(0, 240)}`, response.status);
  }
  const json = (await response.json()) as {
    sheets?: Array<{
      properties?: { sheetId?: number };
      data?: Array<{ columnMetadata?: Array<{ pixelSize?: number }> }>;
    }>;
  };
  const sheet = json.sheets?.find((item) => item.properties?.sheetId === sheetId);
  const metadata = sheet?.data?.[0]?.columnMetadata ?? [];
  return metadata.map((col) => col.pixelSize ?? 0).slice(0, AUDITION_GAP_SHEET_COLUMN_COUNT);
}

async function syncSpreadsheetTabDataCore(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetName: string;
  values: string[][];
  columnCount: number;
  applyPresentation: (input: {
    accessToken: string;
    spreadsheetId: string;
    sheetId: number;
    rowCount: number;
    columnCount: number;
  }) => Promise<void>;
}) {
  await ensureSpreadsheetTabExists(params.accessToken, params.spreadsheetId, params.sheetName.trim());
  const update = await updateSpreadsheetValues({
    accessToken: params.accessToken,
    spreadsheetId: params.spreadsheetId,
    sheetName: params.sheetName,
    values: params.values,
  });

  const dataRowCount = params.values.length;
  const clearFromRow = dataRowCount + 1;
  const lastCol = columnLetter(params.columnCount - 1);
  const clearRange = `${escapeSheetName(params.sheetName)}!A${clearFromRow}:${lastCol}2000`;
  await clearSpreadsheetRange({
    accessToken: params.accessToken,
    spreadsheetId: params.spreadsheetId,
    range: clearRange,
  });

  const sheetId = await fetchSheetId(params.accessToken, params.spreadsheetId, params.sheetName.trim());
  await params.applyPresentation({
    accessToken: params.accessToken,
    spreadsheetId: params.spreadsheetId,
    sheetId,
    rowCount: Math.max(1, dataRowCount),
    columnCount: params.columnCount,
  });

  return {
    updatedRange: update.updatedRange,
    clearedBelowRow: clearFromRow,
    sheetId,
  };
}

/** Audition gap tab (`BGK ra soat chenh lech`) — fixed 9-column layout. */
export async function syncAuditionGapSpreadsheetTabData(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetName: string;
  values: string[][];
  columnCount: number;
}) {
  assertAuditionGapSheetValuesShape(params.values);
  if (params.columnCount !== AUDITION_GAP_SHEET_COLUMN_COUNT) {
    throw new GoogleSheetsApiError(
      `columnCount ${params.columnCount} does not match gap sheet layout (${AUDITION_GAP_SHEET_COLUMN_COUNT})`,
      400,
    );
  }
  return syncSpreadsheetTabDataCore({
    ...params,
    applyPresentation: applyAuditionGapSheetPresentation,
  });
}

/** Dynamic-width tabs (e.g. calibration comparison). */
export async function syncDynamicSpreadsheetTabData(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetName: string;
  values: string[][];
  columnCount: number;
  columnWidthsPx: readonly number[];
}) {
  if (params.columnWidthsPx.length !== params.columnCount) {
    throw new GoogleSheetsApiError(
      `columnWidthsPx length ${params.columnWidthsPx.length} does not match columnCount ${params.columnCount}`,
      400,
    );
  }
  return syncSpreadsheetTabDataCore({
    accessToken: params.accessToken,
    spreadsheetId: params.spreadsheetId,
    sheetName: params.sheetName,
    values: params.values,
    columnCount: params.columnCount,
    applyPresentation: async (presentation) => {
      await applySpreadsheetTabPresentation({
        ...presentation,
        columnWidthsPx: params.columnWidthsPx,
      });
    },
  });
}

/** @deprecated Use syncAuditionGapSpreadsheetTabData or syncDynamicSpreadsheetTabData */
export async function syncSpreadsheetTabData(params: {
  accessToken: string;
  spreadsheetId: string;
  sheetName: string;
  values: string[][];
  columnCount: number;
}) {
  return syncAuditionGapSpreadsheetTabData(params);
}
