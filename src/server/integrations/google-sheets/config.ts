import { getEnv } from "@/config/env";

export const GOOGLE_SHEETS_REQUIRED_SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
] as const;

export type GoogleSheetsConfig = {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  spreadsheetId: string;
  sheetName: string;
  viewerEmails: string[];
};

export type GoogleSheetsRuntimeInfo =
  | { configured: true; spreadsheetId: string; sheetName: string; spreadsheetUrl: string; viewerEmails: string[] }
  | { configured: false; missing: string[]; message: string };

function sheetsEnv() {
  return {
    GOOGLE_SHEETS_CLIENT_ID: process.env.GOOGLE_SHEETS_CLIENT_ID,
    GOOGLE_SHEETS_CLIENT_SECRET: process.env.GOOGLE_SHEETS_CLIENT_SECRET,
    GOOGLE_SHEETS_REFRESH_TOKEN: process.env.GOOGLE_SHEETS_REFRESH_TOKEN,
    GOOGLE_SHEETS_SPREADSHEET_ID: process.env.GOOGLE_SHEETS_SPREADSHEET_ID,
    GOOGLE_SHEETS_SHEET_NAME: process.env.GOOGLE_SHEETS_SHEET_NAME,
    GOOGLE_SHEETS_VIEWER_EMAILS: process.env.GOOGLE_SHEETS_VIEWER_EMAILS,
  };
}

export function spreadsheetUrlForId(spreadsheetId: string): string {
  const fromEnv = process.env.GOOGLE_SHEETS_SHARE_URL?.trim();
  if (fromEnv) return fromEnv;
  return spreadsheetEditUrlForId(spreadsheetId);
}

export function spreadsheetEditUrlForId(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}

export function resolveGoogleSheetsConfig(): { ok: true; config: GoogleSheetsConfig } | { ok: false; missing: string[] } {
  const env = sheetsEnv();
  const missing: string[] = [];
  if (!env.GOOGLE_SHEETS_CLIENT_ID?.trim()) missing.push("GOOGLE_SHEETS_CLIENT_ID");
  if (!env.GOOGLE_SHEETS_CLIENT_SECRET?.trim()) missing.push("GOOGLE_SHEETS_CLIENT_SECRET");
  if (!env.GOOGLE_SHEETS_REFRESH_TOKEN?.trim()) missing.push("GOOGLE_SHEETS_REFRESH_TOKEN");
  if (!env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim()) missing.push("GOOGLE_SHEETS_SPREADSHEET_ID");

  if (missing.length > 0) {
    return { ok: false, missing };
  }

  const viewerEmails =
    env.GOOGLE_SHEETS_VIEWER_EMAILS?.split(/[,\s;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean) ?? [];

  return {
    ok: true,
    config: {
      clientId: env.GOOGLE_SHEETS_CLIENT_ID!.trim(),
      clientSecret: env.GOOGLE_SHEETS_CLIENT_SECRET!.trim(),
      refreshToken: env.GOOGLE_SHEETS_REFRESH_TOKEN!.trim(),
      spreadsheetId: env.GOOGLE_SHEETS_SPREADSHEET_ID!.trim(),
      sheetName:
        env.GOOGLE_SHEETS_SHEET_NAME?.trim().replace(/^["']|["']$/g, "") || "BGK ra soat chenh lech",
      viewerEmails,
    },
  };
}

export function getGoogleSheetsRuntimeInfo(): GoogleSheetsRuntimeInfo {
  const resolved = resolveGoogleSheetsConfig();
  if (!resolved.ok) {
    const gmailOnly =
      Boolean(getEnv().GOOGLE_REFRESH_TOKEN) &&
      !process.env.GOOGLE_SHEETS_REFRESH_TOKEN?.trim();
    return {
      configured: false,
      missing: resolved.missing,
      message: gmailOnly
        ? "Chưa cấu hình Google Sheets riêng (không dùng token Gmail). Thêm GOOGLE_SHEETS_* trước khi đồng bộ."
        : "Chưa cấu hình Google Sheets. Vẫn có thể xuất Excel; thêm GOOGLE_SHEETS_* để đồng bộ.",
    };
  }
  const { config } = resolved;
  return {
    configured: true,
    spreadsheetId: config.spreadsheetId,
    sheetName: config.sheetName,
    spreadsheetUrl: spreadsheetUrlForId(config.spreadsheetId),
    viewerEmails: config.viewerEmails,
  };
}
