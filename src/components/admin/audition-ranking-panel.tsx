"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  buildAuditionRankingExportQuery,
  collectAuditionRankingFilterOptions,
  filterAuditionRankingRows,
  type AuditionRankingQueueFilter,
} from "@/lib/audition-ranking-filters";
import type { AuditionRankingAdminRow } from "@/server/services/audition-admin-insights-service";
import { AuditionRankingTable } from "@/components/admin/audition-ranking-table";

const QUEUE_LINKS: Array<{ value: AuditionRankingQueueFilter; label: string }> = [
  { value: "", label: "Tất cả" },
  { value: "gap", label: "Chênh lệch ≥ 3.0" },
  { value: "band", label: "Top 6–12" },
  { value: "tie", label: "Cần BTC quyết định" },
];

export function AuditionRankingPanel({
  rows,
  initialQueue,
}: {
  rows: AuditionRankingAdminRow[];
  initialQueue: AuditionRankingQueueFilter;
}) {
  const [queue, setQueue] = useState<AuditionRankingQueueFilter>(initialQueue);
  const [q, setQ] = useState("");
  const [institution, setInstitution] = useState("");
  const [province, setProvince] = useState("");

  const filterOptions = useMemo(() => collectAuditionRankingFilterOptions(rows), [rows]);
  const filters = useMemo(
    () => ({ q, institution, province, queue }),
    [q, institution, province, queue],
  );
  const visibleRows = useMemo(() => filterAuditionRankingRows(rows, filters), [rows, filters]);
  const exportHref = `/api/admin/audition-ranking/export${buildAuditionRankingExportQuery(filters)}`;

  return (
    <div className="mt-3 space-y-3">
      <div className="flex flex-wrap gap-2 text-sm">
        {QUEUE_LINKS.map((item) => {
          const active = queue === item.value;
          const href = item.value ? `/admin/finalists?queue=${item.value}` : "/admin/finalists";
          return (
            <Link
              key={item.label}
              href={href}
              onClick={() => setQueue(item.value)}
              className={`rounded-full px-3 py-1 ${active ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}
            >
              {item.label}
            </Link>
          );
        })}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-end">
        <label className="block min-w-[12rem] flex-1 text-sm">
          <span className="text-slate-600">Tìm kiếm</span>
          <input
            type="search"
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Mã đội, tên đội, trường…"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="block min-w-[10rem] text-sm">
          <span className="text-slate-600">Trường/đơn vị</span>
          <select
            value={institution}
            onChange={(event) => setInstitution(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          >
            <option value="">Tất cả</option>
            {filterOptions.institutions.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <label className="block min-w-[10rem] text-sm">
          <span className="text-slate-600">Tỉnh/thành (trường)</span>
          <select
            value={province}
            onChange={(event) => setProvince(event.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2"
          >
            <option value="">Tất cả</option>
            {filterOptions.provinces.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
        <a
          href={exportHref}
          className="inline-flex items-center justify-center rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          Xuất Excel bảng xếp hạng Audition
        </a>
      </div>

      <p className="text-xs text-slate-500">
        Hiển thị {visibleRows.length}/{rows.length} đội · Excel xuất theo bộ lọc hiện tại (toàn bộ kết quả lọc, không
        chỉ trang hiện tại).
      </p>

      <AuditionRankingTable rows={visibleRows} />
    </div>
  );
}
