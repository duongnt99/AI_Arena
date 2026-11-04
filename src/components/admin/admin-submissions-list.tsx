import Link from "next/link";
import type { SubmissionStatus } from "@prisma/client";
import { Badge, Card } from "@/components/ui/form";
import { AdminSubmissionDownloadButton, AdminSubmissionsExportToolbar } from "@/components/admin/admin-submission-download";
import { AdminSubmissionsFilters } from "@/components/admin/admin-submissions-filters";
import { buildAdminSubmissionsListHref } from "@/server/domain/admin-submission-list-params";
import { formatDateTime } from "@/lib/dates";
import { isAdminSubmissionExportEligible } from "@/server/domain/admin-submission-export";

function statusBadgeTone(status: SubmissionStatus): "gold" | "green" | "blue" | undefined {
  if (status === "DRAFT") return "gold";
  if (status === "SUBMITTED") return "green";
  if (status === "WITHDRAWN") return undefined;
  return "blue";
}

type Row = {
  id: string;
  status: SubmissionStatus;
  currentVersionId: string | null;
  updatedAtIso: string;
  submittedAtIso: string | null;
  submissionCode: string;
  attachmentCount: number;
  title: string;
  registration: {
    code: string;
    status: string;
    team: { teamName: string } | null;
    owner: { name: string | null; email: string };
  };
};

export function AdminSubmissionsList({
  items,
  totalCount,
  page,
  pageSize,
  status,
  search,
}: {
  items: Row[];
  totalCount: number;
  page: number;
  pageSize: number;
  status: SubmissionStatus | "ALL";
  search: string;
}) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const from = totalCount === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, totalCount);

  return (
    <div>
      <AdminSubmissionsFilters status={status} search={search} />

      <AdminSubmissionsExportToolbar status={status} search={search} />

      <p className="mt-3 text-sm text-slate-600">
        Hiển thị {from}–{to} / {totalCount} bài nộp
        {status !== "ALL" ? ` (lọc: ${status})` : ""}
      </p>

      <div className="mt-4 space-y-3">
        {items.length === 0 ? (
          <p className="text-sm text-slate-600">Không có bài nộp phù hợp bộ lọc.</p>
        ) : null}
        {items.map((item) => {
          const teamLabel =
            item.registration.team?.teamName ??
            item.registration.owner.name ??
            item.registration.owner.email;
          const canDownload = isAdminSubmissionExportEligible({
            status: item.status,
            currentVersionId: item.currentVersionId,
            registrationStatus: item.registration.status,
          });
          return (
            <Card key={item.id} className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{item.title}</p>
                <p className="text-sm text-slate-600">
                  {teamLabel} · {item.registration.code}
                  {item.submissionCode ? ` · ${item.submissionCode}` : ""}
                </p>
                <p className="text-xs text-slate-500">
                  Cập nhật: {formatDateTime(item.updatedAtIso)}
                  {item.submittedAtIso ? ` · Nộp: ${formatDateTime(item.submittedAtIso)}` : ""}
                  {item.attachmentCount > 0 ? ` · ${item.attachmentCount} tệp đính kèm` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={statusBadgeTone(item.status)}>{item.status}</Badge>
                <Link
                  href={`/admin/submissions/${item.id}`}
                  className="rounded border border-slate-300 px-2.5 py-1 text-sm text-slate-800 hover:bg-slate-50"
                >
                  Xem chi tiết
                </Link>
                {canDownload ? (
                  <AdminSubmissionDownloadButton
                    href={`/api/admin/submissions/${item.id}/download`}
                    label="Tải bài nộp"
                    busyLabel="Đang chuẩn bị file tải…"
                  />
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>

      {totalPages > 1 ? (
        <nav className="mt-6 flex flex-wrap gap-2 text-sm">
          {page > 1 ? (
            <Link
              href={buildAdminSubmissionsListHref({ status, q: search, page: page - 1 })}
              className="underline"
            >
              ← Trang trước
            </Link>
          ) : null}
          <span className="text-slate-600">Trang {page} / {totalPages}</span>
          {page < totalPages ? (
            <Link
              href={buildAdminSubmissionsListHref({ status, q: search, page: page + 1 })}
              className="underline"
            >
              Trang sau →
            </Link>
          ) : null}
        </nav>
      ) : null}
    </div>
  );
}
