"use client";

import { useEffect, useState } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { Card } from "@/components/ui/form";
import type { RegionDistribution } from "@/server/domain/region-statistics";
import { AUDITION_SUBMISSION_REGION_UNMAPPED_LABEL } from "@/lib/admin/audition-submission-constants";
import type { VietnamRegionId } from "@/server/domain/vietnam-region";

const REGION_COLOR: Record<VietnamRegionId, string> = {
  BAC: "#3B6EA5",
  TRUNG: "#C4843A",
  NAM: "#2F7D6D",
};

const UNMAPPED_COLOR = "#94A3B8";

type ChartPoint = {
  id: string;
  label: string;
  count: number;
  percent: number;
  color: string;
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
        {point.label} — {point.count.toLocaleString("vi-VN")} bài ({formatPercent(point.percent)})
      </p>
    </div>
  );
}

export function AuditionSubmissionRegionChart({ distribution }: { distribution: RegionDistribution }) {
  const [chartReady, setChartReady] = useState(false);
  useEffect(() => {
    setChartReady(true);
  }, []);

  const chartData: ChartPoint[] = [
    ...distribution.slices
      .filter((slice) => slice.count > 0)
      .map((slice) => ({
        id: slice.id,
        label: slice.label,
        count: slice.count,
        percent: slice.percent,
        color: REGION_COLOR[slice.id],
      })),
    ...(distribution.unmapped > 0
      ? [
          {
            id: "UNMAPPED",
            label: AUDITION_SUBMISSION_REGION_UNMAPPED_LABEL,
            count: distribution.unmapped,
            percent:
              distribution.total === 0
                ? 0
                : Math.round((distribution.unmapped / distribution.total) * 1000) / 10,
            color: UNMAPPED_COLOR,
          },
        ]
      : []),
  ];

  return (
    <Card className="p-4 sm:p-5">
      <div>
        <h3 className="font-semibold">Bài nộp vòng Audition theo miền</h3>
        <p className="mt-0.5 max-w-xl text-sm text-slate-600">
          Bài đã Submit hợp lệ (SUBMITTED, UNDER_REVIEW, SCORED, LOCKED), mỗi đội tối đa một bài, theo trường đội
          trưởng.
        </p>
      </div>

      <div className="mt-3 grid grid-cols-1 items-center gap-3 lg:grid-cols-[minmax(18rem,24rem)_minmax(0,1fr)] lg:gap-6">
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
                    <Cell key={slice.id} fill={slice.color} />
                  ))}
                </Pie>
                <Tooltip content={<ChartTooltip />} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-full items-center justify-center rounded-2xl bg-slate-50 text-sm text-slate-500">
              {chartData.length === 0 ? "Chưa có bài nộp Audition hợp lệ." : "Đang vẽ biểu đồ…"}
            </div>
          )}
          {distribution.total > 0 ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="max-w-[11rem] px-2 text-center">
                <p className="text-4xl font-semibold tracking-tight text-slate-900">
                  {distribution.total.toLocaleString("vi-VN")}
                </p>
                <p className="text-sm text-slate-600">bài nộp</p>
                <p className="mt-1 text-[11px] leading-snug text-slate-500">
                  {distribution.mappedTotal.toLocaleString("vi-VN")} đã phân loại ·{" "}
                  {distribution.unmapped.toLocaleString("vi-VN")} chưa xác định
                </p>
              </div>
            </div>
          ) : null}
        </div>

        <div className="space-y-3">
          {chartData.map((slice) => (
            <div key={slice.id}>
              <div className="flex items-baseline justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                  />
                  <p className="truncate text-sm text-slate-700">{slice.label}</p>
                </div>
                <p className="shrink-0 text-sm tabular-nums text-slate-900">
                  <span className="font-semibold">{slice.count.toLocaleString("vi-VN")}</span>
                  <span className="ml-3 inline-block w-14 text-right text-slate-500">
                    {formatPercent(slice.percent)}
                  </span>
                </p>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
                <div
                  className="h-full rounded-full"
                  style={{ width: `${Math.min(slice.percent, 100)}%`, backgroundColor: slice.color }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
}
