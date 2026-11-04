"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Building2, Info, RefreshCw, Users, UsersRound } from "lucide-react";
import { Card } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import type { SchoolStatisticsDashboard } from "@/server/services/school-statistics-service";
import { AuditionSubmissionRegionChart } from "@/components/admin/audition-submission-region-chart";
import { AuditionSubmissionSchoolTable } from "@/components/admin/audition-submission-school-table";
import { RegionDistributionSection } from "@/components/admin/region-distribution-section";
import { SchoolInstitutionDrilldownDialog } from "@/components/admin/school-institution-drilldown-dialog";
import { splitSchoolStatisticsInstitutions } from "@/lib/admin/school-statistics-rows";

const POLL_INTERVAL_MS = 15_000;

type SortKey = "memberCount" | "representativeTeamCount" | "participatingTeamCount" | "name";
type MetricKey = "memberCount" | "representativeTeamCount" | "participatingTeamCount";

function formatTime(value: Date) {
  return value.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function rowLabel(row: SchoolStatisticsDashboard["institutions"][number]) {
  if (row.code) {
    const shortName = row.label.includes("—") ? row.label.split("—").slice(1).join("—").trim() : row.label;
    return `${row.code} — ${shortName}`;
  }
  return row.label;
}

function metricLabel(metric: MetricKey) {
  switch (metric) {
    case "memberCount":
      return "thành viên";
    case "representativeTeamCount":
      return "đội đại diện";
    case "participatingTeamCount":
      return "đội có thành viên";
  }
}

export function SchoolStatisticsSection({ initialStats }: { initialStats: SchoolStatisticsDashboard }) {
  const [stats, setStats] = useState(initialStats);
  const [lastUpdated, setLastUpdated] = useState<Date>(() => new Date());
  const [error, setError] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("memberCount");
  const [metric, setMetric] = useState<MetricKey>("memberCount");
  const [selectedInstitution, setSelectedInstitution] = useState<
    SchoolStatisticsDashboard["institutions"][number] | null
  >(null);
  const [drilldownOpen, setDrilldownOpen] = useState(false);
  const inFlightRef = useRef(false);

  const openInstitution = useCallback((row: SchoolStatisticsDashboard["institutions"][number]) => {
    setSelectedInstitution(row);
    setDrilldownOpen(true);
  }, []);

  const refresh = useCallback(async (manual = false) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (manual) setIsRefreshing(true);
    try {
      const response = await fetch("/api/admin/school-statistics", {
        cache: "no-store",
        headers: { Accept: "application/json" },
      });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload = (await response.json()) as SchoolStatisticsDashboard;
      setStats(payload);
      setLastUpdated(new Date());
      setError(null);
    } catch {
      setError("Không tải được thống kê mới. Sẽ thử lại sau.");
    } finally {
      inFlightRef.current = false;
      if (manual) setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let intervalId: number | undefined;

    const startPolling = () => {
      if (intervalId) window.clearInterval(intervalId);
      intervalId = window.setInterval(() => {
        if (document.visibilityState === "visible") {
          void refresh(false);
        }
      }, POLL_INTERVAL_MS);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void refresh(false);
        startPolling();
      } else if (intervalId) {
        window.clearInterval(intervalId);
        intervalId = undefined;
      }
    };

    startPolling();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      if (intervalId) window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [refresh]);

  const { canonicalRows, customRows, chartRows, tableCanonical, tableCustom } = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase("vi");
    const filterRow = (row: SchoolStatisticsDashboard["institutions"][number]) => {
      if (!normalized) return true;
      return (
        row.label.toLocaleLowerCase("vi").includes(normalized) ||
        (row.code?.toLocaleLowerCase("vi").includes(normalized) ?? false)
      );
    };
    const sortRows = (rows: SchoolStatisticsDashboard["institutions"]) =>
      [...rows].sort((a, b) => {
        if (sortKey === "name") return a.label.localeCompare(b.label, "vi");
        return b[sortKey] - a[sortKey] || a.label.localeCompare(b.label, "vi");
      });

    const { canonical, custom } = splitSchoolStatisticsInstitutions(stats.institutions);
    const canonicalFiltered = sortRows(canonical.filter(filterRow));
    const customFiltered = sortRows(custom.filter(filterRow));
    const metricSortedCanonical = sortRows(canonical).sort((a, b) => b[metric] - a[metric] || a.label.localeCompare(b.label, "vi"));

    return {
      canonicalRows: canonical,
      customRows: custom,
      chartRows: metricSortedCanonical,
      tableCanonical: canonicalFiltered,
      tableCustom: customFiltered,
    };
  }, [query, sortKey, metric, stats.institutions]);

  const maxMetric = Math.max(...chartRows.map((row) => row[metric]), 1);

  return (
    <section className="mt-8 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold sm:text-2xl">Thống kê trường tham gia</h2>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">
            Dashboard thống kê số trường/đội/thành viên đã đăng ký, không phải số đội còn active trong
            bracket. Tự làm mới mỗi 15 giây khi tab đang mở.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-xs text-slate-500">Cập nhật lần cuối: {formatTime(lastUpdated)}</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isRefreshing}
            onClick={() => void refresh(true)}
          >
            <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
            {isRefreshing ? "Đang tải…" : "Làm mới"}
          </Button>
        </div>
      </div>

      {error ? <p className="text-sm text-amber-700" role="status">{error}</p> : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="flex items-center gap-4">
          <div className="rounded-2xl bg-slate-100 p-3 text-slate-700">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm text-slate-600">Trường tham gia</p>
            <p className="text-2xl font-semibold">{stats.summary.institutionCount}</p>
            <p className="mt-1 text-xs text-slate-500">
              {stats.summary.institutionCount} trường chuẩn hóa · {stats.summary.distinctCustomInstitutionCount} chưa chuẩn hóa
            </p>
          </div>
        </Card>
        <Card className="flex items-center gap-4">
          <div className="rounded-2xl bg-slate-100 p-3 text-slate-700">
            <UsersRound className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm text-slate-600">Đội thi</p>
            <p className="text-2xl font-semibold">{stats.summary.teamCount}</p>
          </div>
        </Card>
        <Card className="flex items-center gap-4 lg:col-span-1">
          <div className="rounded-2xl bg-slate-100 p-3 text-slate-700">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <p className="text-sm text-slate-600">Thành viên</p>
            <p className="text-2xl font-semibold">{stats.summary.memberCount}</p>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <RegionDistributionSection regions={stats.regions} />
        <AuditionSubmissionRegionChart distribution={stats.auditionSubmissions.regions} />
      </div>

      <AuditionSubmissionSchoolTable data={stats.auditionSubmissions} />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-semibold">Các trường/đơn vị tham gia</h3>
          <p className="text-sm text-slate-600">Xếp theo số {metricLabel(metric)} (toàn bộ {canonicalRows.length} trường chuẩn hóa)</p>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["memberCount", "Thành viên"],
                ["representativeTeamCount", "Đội đại diện"],
                ["participatingTeamCount", "Đội có thành viên"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                className={`rounded-full px-3 py-1 text-sm ${metric === value ? "bg-slate-900 text-white" : "bg-slate-100"}`}
                onClick={() => setMetric(value)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-4 max-h-[min(28rem,70vh)] space-y-3 overflow-y-auto pr-1">
          {chartRows.map((row, index) => (
            <div key={row.key}>
              <div className="mb-1 flex flex-wrap items-center justify-between gap-3 text-sm">
                <button
                  type="button"
                  className="text-left font-medium text-slate-900 underline-offset-2 hover:underline"
                  onClick={() => openInstitution(row)}
                >
                  {index + 1}. {rowLabel(row)}
                </button>
                <span className="text-slate-600">
                  {row.memberCount} thành viên · {row.representativeTeamCount} đội đại diện
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100">
                <div
                  className="h-2 rounded-full bg-slate-700 transition-[width] duration-300"
                  style={{ width: `${Math.max(8, (row[metric] / maxMetric) * 100)}%` }}
                />
              </div>
            </div>
          ))}
          {customRows.length > 0 ? (
            <div className="mt-6 border-t border-dashed border-slate-200 pt-4">
              <p className="mb-3 text-sm font-medium text-slate-700">Khác / Chưa chuẩn hóa</p>
              <div className="space-y-3">
                {customRows
                  .slice()
                  .sort((a, b) => b[metric] - a[metric] || a.label.localeCompare(b.label, "vi"))
                  .map((row) => (
                    <div key={row.key} className="rounded-xl border border-amber-100 bg-amber-50/50 p-3">
                      <button
                        type="button"
                        className="text-left text-sm font-medium text-slate-900 underline-offset-2 hover:underline"
                        onClick={() => openInstitution(row)}
                      >
                        {row.label}
                      </button>
                      <p className="mt-1 text-xs text-slate-600">
                        {row.memberCount} thành viên · {row.representativeTeamCount} đội đại diện ·{" "}
                        {row.participatingTeamCount} đội có thành viên
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          ) : null}
        </div>
      </Card>

      <Card>
        <div className="flex flex-wrap gap-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Tìm theo mã hoặc tên trường"
            className="h-11 min-w-[12rem] flex-1 rounded-xl border px-3"
          />
          <select
            value={sortKey}
            onChange={(event) => setSortKey(event.target.value as SortKey)}
            className="h-11 rounded-xl border px-3"
          >
            <option value="memberCount">Sắp xếp: thành viên</option>
            <option value="representativeTeamCount">Sắp xếp: đội đại diện</option>
            <option value="participatingTeamCount">Sắp xếp: đội có thành viên</option>
            <option value="name">Sắp xếp: tên</option>
          </select>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="min-w-[720px] w-full text-sm">
            <thead className="bg-slate-50 text-left text-slate-600">
              <tr>
                <th className="px-3 py-2">Mã</th>
                <th className="px-3 py-2">Trường</th>
                <th className="px-3 py-2">Thành viên</th>
                <th className="px-3 py-2">
                  <span className="inline-flex items-center gap-1" title="Đội được tính theo trường của nhóm trưởng. Mỗi đội chỉ có một trường đại diện.">
                    Đội đại diện <Info className="h-3.5 w-3.5" />
                  </span>
                </th>
                <th className="px-3 py-2">
                  <span
                    className="inline-flex items-center gap-1"
                    title="Số đội có ít nhất một thành viên thuộc trường. Một đội liên trường có thể được tính tại nhiều trường."
                  >
                    Đội có thành viên <Info className="h-3.5 w-3.5" />
                  </span>
                </th>
              </tr>
            </thead>
            <tbody>
              {tableCanonical.map((row) => (
                <tr key={row.key} className="border-t">
                  <td className="px-3 py-2">
                    {row.code ? (
                      <button
                        type="button"
                        className="font-medium text-slate-900 underline-offset-2 hover:underline"
                        onClick={() => openInstitution(row)}
                      >
                        {row.code}
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      className="text-left text-slate-900 underline-offset-2 hover:underline"
                      onClick={() => openInstitution(row)}
                    >
                      {row.label}
                    </button>
                  </td>
                  <td className="px-3 py-2">{row.memberCount}</td>
                  <td className="px-3 py-2">{row.representativeTeamCount}</td>
                  <td className="px-3 py-2">{row.participatingTeamCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {tableCustom.length > 0 ? (
            <div className="mt-6 border-t border-dashed border-slate-200 pt-4">
              <p className="mb-2 text-sm font-medium text-slate-700">Khác / Chưa chuẩn hóa</p>
              <table className="min-w-[720px] w-full text-sm">
                <tbody>
                  {tableCustom.map((row) => (
                    <tr key={row.key} className="border-t bg-amber-50/40">
                      <td className="px-3 py-2">—</td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className="text-left text-slate-900 underline-offset-2 hover:underline"
                          onClick={() => openInstitution(row)}
                        >
                          {row.label}
                        </button>
                      </td>
                      <td className="px-3 py-2">{row.memberCount}</td>
                      <td className="px-3 py-2">{row.representativeTeamCount}</td>
                      <td className="px-3 py-2">{row.participatingTeamCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </Card>

      <SchoolInstitutionDrilldownDialog
        institution={selectedInstitution}
        open={drilldownOpen}
        onOpenChange={setDrilldownOpen}
      />
    </section>
  );
}
