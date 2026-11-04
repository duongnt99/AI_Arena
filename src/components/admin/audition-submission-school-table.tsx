"use client";

import { useMemo, useState } from "react";
import { Card } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { AUDITION_SUBMISSION_REGION_UNMAPPED_LABEL } from "@/lib/admin/audition-submission-constants";
import type { AuditionSubmissionStatisticsPayload } from "@/server/services/school-statistics-service";
import type { VietnamRegionClassification } from "@/server/domain/vietnam-region";

const PAGE_SIZE = 15;

type SortKey =
  | "submittedSubmissionCount"
  | "submitEventCount"
  | "submissionRatePercent"
  | "registeredTeamCount"
  | "name";

type RegionFilter = "ALL" | VietnamRegionClassification;

function rowLabel(row: AuditionSubmissionStatisticsPayload["schools"][number]) {
  if (row.code) {
    const shortName = row.label.includes("—") ? row.label.split("—").slice(1).join("—").trim() : row.label;
    return `${row.code} — ${shortName}`;
  }
  return row.label;
}

function formatPercent(value: number): string {
  return `${value.toLocaleString("vi-VN")}%`;
}

export function AuditionSubmissionSchoolTable({
  data,
}: {
  data: AuditionSubmissionStatisticsPayload;
}) {
  const [query, setQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState<RegionFilter>("ALL");
  const [sortKey, setSortKey] = useState<SortKey>("submittedSubmissionCount");
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi");
    return data.schools.filter((row) => {
      if (regionFilter !== "ALL" && row.region !== regionFilter) return false;
      if (!normalized) return true;
      return (
        row.label.toLocaleLowerCase("vi").includes(normalized) ||
        (row.code?.toLocaleLowerCase("vi").includes(normalized) ?? false)
      );
    });
  }, [data.schools, query, regionFilter]);

  const sorted = useMemo(() => {
    return [...filtered].sort((a, b) => {
      if (sortKey === "name") return a.label.localeCompare(b.label, "vi");
      return b[sortKey] - a[sortKey] || a.label.localeCompare(b.label, "vi");
    });
  }, [filtered, sortKey]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageRows = sorted.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const showSubmitEvents = data.submitEvents.reliable;

  return (
    <Card className="overflow-hidden">
      <div className="border-b border-slate-100 p-4 sm:p-5">
        <h3 className="font-semibold">Thống kê bài nộp theo trường</h3>
        <p className="mt-1 text-sm text-slate-600">
          Đội đăng ký theo cùng logic thống kê trường/đội hiện tại (đội trưởng). Tỷ lệ nộp = đội có bài hợp lệ / đội
          đăng ký.
        </p>
        {data.submitEvents.message ? (
          <p className="mt-2 text-sm text-amber-800" role="status">{data.submitEvents.message}</p>
        ) : null}
        <div className="mt-4 flex flex-wrap gap-3">
          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Tìm theo tên trường"
            className="h-11 min-w-[12rem] flex-1 rounded-xl border px-3"
          />
          <select
            value={regionFilter}
            onChange={(event) => {
              setRegionFilter(event.target.value as RegionFilter);
              setPage(1);
            }}
            className="h-11 rounded-xl border px-3"
          >
            <option value="ALL">Tất cả miền</option>
            <option value="BAC">Miền Bắc</option>
            <option value="TRUNG">Miền Trung</option>
            <option value="NAM">Miền Nam</option>
            <option value="UNMAPPED">{AUDITION_SUBMISSION_REGION_UNMAPPED_LABEL}</option>
          </select>
          <select
            value={sortKey}
            onChange={(event) => setSortKey(event.target.value as SortKey)}
            className="h-11 rounded-xl border px-3"
          >
            <option value="submittedSubmissionCount">Sắp xếp: số bài nộp</option>
            <option value="submitEventCount">Sắp xếp: số lần Submit</option>
            <option value="submissionRatePercent">Sắp xếp: tỷ lệ nộp</option>
            <option value="registeredTeamCount">Sắp xếp: đội đăng ký</option>
            <option value="name">Sắp xếp: tên trường</option>
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-50 text-left text-slate-600">
            <tr>
              <th className="px-4 py-3 font-medium">Trường</th>
              <th className="px-4 py-3 font-medium">Miền</th>
              <th className="px-4 py-3 text-right font-medium">Đội đăng ký</th>
              <th className="px-4 py-3 text-right font-medium">Số bài nộp</th>
              <th className="px-4 py-3 text-right font-medium">Số lần Submit</th>
              <th className="px-4 py-3 text-right font-medium">Tỷ lệ nộp</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                  Không có trường phù hợp bộ lọc.
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr key={row.key} className="border-t border-slate-100">
                  <td className="px-4 py-3 font-medium text-slate-900">{rowLabel(row)}</td>
                  <td className="px-4 py-3 text-slate-700">{row.regionLabel}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.registeredTeamCount}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{row.submittedSubmissionCount}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                    {showSubmitEvents ? row.submitEventCount : "—"}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">{formatPercent(row.submissionRatePercent)}</td>
                </tr>
              ))
            )}
          </tbody>
          <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-medium">
            <tr>
              <td className="px-4 py-3" colSpan={2}>Tổng cộng</td>
              <td className="px-4 py-3 text-right tabular-nums">{data.totals.registeredTeamCount}</td>
              <td className="px-4 py-3 text-right tabular-nums">{data.totals.submittedSubmissionCount}</td>
              <td className="px-4 py-3 text-right tabular-nums">
                {showSubmitEvents ? data.totals.submitEventCount : "—"}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">
                {formatPercent(data.totals.submissionRatePercent)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {sorted.length > PAGE_SIZE ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
          <p className="text-sm text-slate-600">
            {sorted.length.toLocaleString("vi-VN")} trường · trang {currentPage}/{pageCount}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              Trước
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage >= pageCount}
              onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
            >
              Sau
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
