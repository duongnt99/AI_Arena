"use client";

import { useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card } from "@/components/ui/form";
import type { RegionDistribution, RegionStatistics } from "@/server/domain/region-statistics";
import type { VietnamRegionId } from "@/server/domain/vietnam-region";

const REGION_COLOR: Record<VietnamRegionId, string> = {
  BAC: "#3B6EA5",
  TRUNG: "#C4843A",
  NAM: "#2F7D6D",
};

type Metric = "institutions" | "teams";

type ChartPoint = {
  id: VietnamRegionId;
  label: string;
  count: number;
  percent: number;
  noun: string;
};

function formatPercent(value: number): string {
  return Number.isInteger(value) ? `${value}%` : `${value.toLocaleString("vi-VN")}%`;
}

function ChartTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ChartPoint }>;
}) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm shadow-md">
      <p className="font-medium text-slate-900">
        {point.label} — {point.count.toLocaleString("vi-VN")} {point.noun} ({formatPercent(point.percent)})
      </p>
    </div>
  );
}

export function RegionDistributionSection({ regions }: { regions: RegionStatistics }) {
  const [metric, setMetric] = useState<Metric>("institutions");
  const [shown, setShown] = useState(true);
  const [chartReady, setChartReady] = useState(false);
  useEffect(() => {
    setChartReady(true);
  }, []);

  const distribution: RegionDistribution = regions[metric];
  const noun = metric === "institutions" ? "trường" : "đội";
  const chartData: ChartPoint[] = distribution.slices
    .filter((slice) => slice.count > 0)
    .map((slice) => ({ ...slice, noun }));

  const selectMetric = (next: Metric) => {
    if (next === metric) return;
    setShown(false);
    window.setTimeout(() => {
      setMetric(next);
      setShown(true);
    }, 140);
  };

  return (
    <Card className="p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-semibold">Thống kê theo miền</h3>
          <p className="mt-0.5 max-w-xl text-sm text-slate-600">
            {metric === "institutions"
              ? "Chỉ tính trường đã chuẩn hóa trong danh mục."
              : "Mỗi đội một miền, theo trường của đội trưởng."}
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-0.5" role="tablist" aria-label="Chỉ số theo miền">
          {(
            [
              ["institutions", "Trường/đơn vị"],
              ["teams", "Đội thi"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={metric === value}
              className={`rounded-md px-3 py-1 text-sm transition-colors ${
                metric === value ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
              }`}
              onClick={() => selectMetric(value)}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`mt-3 grid grid-cols-1 items-center gap-3 transition-opacity duration-200 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)] lg:gap-6 ${
          shown ? "opacity-100" : "opacity-0"
        }`}
      >
        <div className="relative mx-auto h-72 w-full max-w-md sm:h-80 lg:h-[22rem]">
          {chartReady && chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="count"
                  nameKey="label"
                  innerRadius="64%"
                  outerRadius="90%"
                  paddingAngle={1.5}
                  stroke="#fff"
                  strokeWidth={2}
                  isAnimationActive={false}
                >
                  {chartData.map((slice) => (
                    <Cell key={slice.id} fill={REGION_COLOR[slice.id]} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-2xl bg-slate-50 text-sm text-slate-500">
              {chartData.length === 0 ? "Chưa có đơn vị đã phân loại theo miền." : "Đang vẽ biểu đồ…"}
            </div>
          )}
          {distribution.total > 0 ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="max-w-[11rem] px-2 text-center">
                <p className="text-4xl font-semibold tracking-tight text-slate-900">
                  {distribution.total.toLocaleString("vi-VN")}
                </p>
                <p className="text-sm text-slate-600">{metric === "institutions" ? "trường chuẩn hóa" : "đội thi"}</p>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  {distribution.mappedTotal.toLocaleString("vi-VN")} đã phân loại ·{" "}
                  {distribution.unmapped.toLocaleString("vi-VN")} chưa phân loại
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          {distribution.slices.map((slice) => (
            <div key={slice.id}>
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: REGION_COLOR[slice.id] }} />
                  <p className="truncate text-sm text-slate-700">{slice.label}</p>
                </div>
                <p className="shrink-0 text-sm tabular-nums text-slate-900">
                  <span className="font-semibold">{slice.count.toLocaleString("vi-VN")}</span>
                  <span className="ml-3 inline-block w-14 text-right text-slate-500">{formatPercent(slice.percent)}</span>
                </p>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(slice.percent, 100)}%`, backgroundColor: REGION_COLOR[slice.id] }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
