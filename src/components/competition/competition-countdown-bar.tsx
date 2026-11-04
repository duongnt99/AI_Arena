"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Clock3 } from "lucide-react";
import type { CompetitionCountdownModel } from "@/server/domain/competition-countdown";
import {
  remainingMsToTarget,
  splitRemainingMs,
} from "@/server/domain/competition-countdown";

type Props = CompetitionCountdownModel;

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function CountdownDigits({
  remainingMs,
  showTimer,
}: {
  remainingMs: number;
  showTimer: boolean;
}) {
  const parts = splitRemainingMs(remainingMs);
  const boxes = [
    { value: parts.days, label: "Ngày" },
    { value: parts.hours, label: "Giờ" },
    { value: parts.minutes, label: "Phút" },
    { value: parts.seconds, label: "Giây" },
  ];

  return (
    <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
      {boxes.map((box, index) => (
        <div key={box.label} className="flex items-center gap-1 sm:gap-1.5">
          <div className="flex flex-col items-center">
            <span
              className="flex min-w-[2.5rem] items-center justify-center rounded-md border border-[#f8d7da] bg-white px-1.5 py-0.5 text-lg font-extrabold tabular-nums text-[#c5221f] shadow-sm sm:min-w-[2.75rem] sm:px-2 sm:py-1 sm:text-2xl"
              suppressHydrationWarning
            >
              {showTimer ? pad2(box.value) : "--"}
            </span>
            <span className="mt-0.5 text-[10px] font-medium text-slate-500 sm:text-[11px]">{box.label}</span>
          </div>
          {index < boxes.length - 1 ? (
            <span className="pb-4 text-lg font-bold leading-none text-[#c5221f] sm:text-2xl">:</span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function CompetitionCountdownBar(props: Props) {
  const router = useRouter();
  const [nowMs, setNowMs] = useState(() => new Date(props.serverNowIso).getTime());
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
    setNowMs(Date.now());
    const tick = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [props.targetAtIso, props.serverNowIso]);

  const remainingMs = useMemo(
    () => remainingMsToTarget(new Date(nowMs), props.targetAtIso),
    [nowMs, props.targetAtIso],
  );

  useEffect(() => {
    if (!hydrated) return;
    if (props.milestone === "FINALS_LIVE") return;
    if (remainingMs > 0) return;
    router.refresh();
  }, [hydrated, remainingMs, props.milestone, router]);

  const showTimer = props.milestone !== "FINALS_LIVE";

  const ctaNode = props.cta.disabled ? (
    <span
      className="inline-flex w-full shrink-0 items-center justify-center rounded-full bg-slate-300 px-5 py-2 text-sm font-bold text-slate-600 sm:w-auto sm:px-6 sm:py-2.5 sm:text-base"
    >
      {props.cta.label}
    </span>
  ) : (
    <Link
      href={props.cta.href}
      className="inline-flex w-full shrink-0 items-center justify-center rounded-full bg-[#db4437] px-5 py-2 text-sm font-bold text-white no-underline transition hover:bg-[#bd352a] sm:w-auto sm:px-6 sm:py-2.5 sm:text-base"
    >
      {props.cta.label}
    </Link>
  );

  return (
    <section
      className="relative z-[49] shrink-0 border-b border-[#f8d7da] bg-[#fff5f5] px-4 py-2.5 text-[#3c4043] sm:px-6 sm:py-3"
      aria-label="Đếm ngược sự kiện"
    >
      <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-center gap-3 sm:flex-row sm:flex-wrap sm:gap-x-5 md:gap-x-8 lg:gap-x-10">
        <div className="flex max-w-full items-center justify-center gap-2 text-center sm:shrink-0 sm:text-left">
          <Clock3 className="h-5 w-5 shrink-0 text-[#c5221f]" aria-hidden />
          <p className="text-sm font-bold leading-snug text-[#c5221f] sm:text-base">
            {props.headline}
            {props.hasOverride ? (
              <span className="ml-1 text-xs font-semibold text-emerald-800">(gia hạn riêng)</span>
            ) : null}
          </p>
        </div>

        {showTimer ? <CountdownDigits remainingMs={remainingMs} showTimer={hydrated} /> : null}

        {ctaNode}
      </div>
    </section>
  );
}
