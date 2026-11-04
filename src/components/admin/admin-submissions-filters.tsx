"use client";

import { useRouter } from "next/navigation";
import type { SubmissionStatus } from "@prisma/client";
import { buildAdminSubmissionsListHref } from "@/server/domain/admin-submission-list-params";

const STATUS_OPTIONS: Array<{ value: SubmissionStatus | "ALL"; label: string }> = [
  { value: "ALL", label: "Tất cả" },
  { value: "DRAFT", label: "DRAFT" },
  { value: "SUBMITTED", label: "SUBMITTED" },
  { value: "WITHDRAWN", label: "WITHDRAWN" },
  { value: "LOCKED", label: "LOCKED" },
  { value: "UNDER_REVIEW", label: "UNDER_REVIEW" },
  { value: "SCORED", label: "SCORED" },
  { value: "NEEDS_UPDATE", label: "NEEDS_UPDATE" },
];

export function AdminSubmissionsFilters({
  status,
  search,
}: {
  status: SubmissionStatus | "ALL";
  search: string;
}) {
  const router = useRouter();

  return (
    <div className="mt-4 flex flex-wrap items-end gap-3">
      <label className="text-sm">
        <span className="mb-1 block text-slate-600">Trạng thái</span>
        <select
          value={status}
          className="rounded border border-slate-300 px-2 py-1.5 text-sm"
          onChange={(event) => {
            const nextStatus = event.target.value as SubmissionStatus | "ALL";
            router.push(buildAdminSubmissionsListHref({ status: nextStatus, q: search }));
          }}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </label>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const form = event.currentTarget;
          const q = new FormData(form).get("q")?.toString().trim() ?? "";
          router.push(buildAdminSubmissionsListHref({ status, q }));
        }}
      >
        <label className="text-sm">
          <span className="mb-1 block text-slate-600">Tìm kiếm</span>
          <input
            name="q"
            type="search"
            defaultValue={search}
            key={`q-${search}`}
            placeholder="Mã ĐK, đội, email…"
            className="min-w-[200px] rounded border border-slate-300 px-2 py-1.5 text-sm"
          />
        </label>
        <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 text-sm text-white">
          Tìm kiếm
        </button>
      </form>
    </div>
  );
}
