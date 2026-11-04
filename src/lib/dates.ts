import { formatInTimeZone, fromZonedTime } from "date-fns-tz";

export const APP_TIMEZONE = "Asia/Ho_Chi_Minh";

export function formatDateTime(value: Date | string | null | undefined): string {
  if (!value) return "Đang cập nhật";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Đang cập nhật";
  return formatInTimeZone(date, APP_TIMEZONE, "dd/MM/yyyy HH:mm");
}

export function formatDateTimeSeconds(value: Date | string | null | undefined): string {
  if (!value) return "Đang cập nhật";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Đang cập nhật";
  return formatInTimeZone(date, APP_TIMEZONE, "dd/MM/yyyy HH:mm:ss");
}

export function formatDate(value: Date | string | null | undefined): string {
  if (!value) return "Đang cập nhật";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Đang cập nhật";
  return formatInTimeZone(date, APP_TIMEZONE, "dd/MM/yyyy");
}

export function serverNow(): Date {
  return new Date();
}

export function toDatetimeLocalInput(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return formatInTimeZone(date, APP_TIMEZONE, "yyyy-MM-dd'T'HH:mm");
}

export function toDatetimeLocalInputSeconds(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return formatInTimeZone(date, APP_TIMEZONE, "yyyy-MM-dd'T'HH:mm:ss");
}

export function parseDatetimeLocalInput(value: string, label: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  const normalized = raw.length === 16 ? `${raw}:00` : raw;
  const parsed = fromZonedTime(normalized, APP_TIMEZONE);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`${label} không hợp lệ.`);
  }
  return parsed.toISOString();
}

export function assertOpenBeforeClose(params: {
  openAt: string | null;
  closeAt: string | null;
  label: string;
}) {
  if (!params.openAt || !params.closeAt) return;
  if (new Date(params.openAt).getTime() > new Date(params.closeAt).getTime()) {
    throw new Error(`${params.label}: thời điểm mở phải trước hoặc trùng thời điểm đóng.`);
  }
}
