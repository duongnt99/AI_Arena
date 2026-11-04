import type { SubmissionStatus } from "@prisma/client";

export const ADMIN_SUBMISSION_LIST_STATUSES = [
  "ALL",
  "DRAFT",
  "SUBMITTED",
  "WITHDRAWN",
  "LOCKED",
  "UNDER_REVIEW",
  "SCORED",
  "NEEDS_UPDATE",
] as const;

export type AdminSubmissionListStatus = (typeof ADMIN_SUBMISSION_LIST_STATUSES)[number];

const VALID_STATUS_SET = new Set<string>(ADMIN_SUBMISSION_LIST_STATUSES);

export function parseAdminSubmissionListStatus(raw: string | undefined): SubmissionStatus | "ALL" {
  const value = raw?.trim() ?? "ALL";
  if (!VALID_STATUS_SET.has(value)) return "ALL";
  return value as SubmissionStatus | "ALL";
}

export function parseAdminSubmissionListPage(raw: string | undefined): number {
  const parsed = Number.parseInt(raw ?? "1", 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return Math.min(parsed, 10_000);
}

export function clampAdminSubmissionListPage(page: number, totalCount: number, pageSize: number): number {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  return Math.min(Math.max(1, page), totalPages);
}

export function parseAdminSubmissionListSearch(raw: string | undefined): string {
  return raw?.trim() ?? "";
}

export function buildAdminSubmissionsListHref(params: {
  status: SubmissionStatus | "ALL";
  q: string;
  page?: number;
}): string {
  const search = new URLSearchParams();
  if (params.status !== "ALL") search.set("status", params.status);
  if (params.q) search.set("q", params.q);
  if (params.page && params.page > 1) search.set("page", String(params.page));
  const query = search.toString();
  return query ? `/admin/submissions?${query}` : "/admin/submissions";
}
