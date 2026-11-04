import { LandingBackground } from "@/components/public/landing/landing-background";
import { FormattedText } from "@/components/public/formatted-text";
import type { ScheduleTimelineDetailItem } from "@/lib/public-timeline";

const PHASE_COLORS = ["#4285f4", "#db4437", "#f4b400", "#0f9d58"];

export function PublicSchedulePage({ items }: { items: ScheduleTimelineDetailItem[] }) {
  return (
    <div className="landing-shell relative isolate min-h-screen overflow-hidden bg-[#fcf9f8]">
      <LandingBackground />
      <div className="landing-grid relative z-10 px-5 py-12 md:px-8 md:py-16">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="display text-[clamp(2rem,4vw,2.75rem)] font-extrabold text-[#062f73]">Lịch trình cuộc thi</h1>
          <p className="mt-3 text-sm text-[#062f73]/80 md:text-base">
            Các mốc dưới đây đồng bộ với timeline trên trang chủ. Mốc chưa chốt có thể gắn nhãn Dự kiến.
          </p>
        </div>

        <ol className="relative mx-auto mt-12 max-w-3xl space-y-6 border-l-2 border-[#4285f4]/25 pl-8 md:pl-10">
          {items.map((item, index) => {
            const color = PHASE_COLORS[index % PHASE_COLORS.length];
            return (
              <li key={item.id} className="relative">
                <span
                  className="absolute -left-[2.35rem] top-1 flex h-4 w-4 rounded-full border-2 border-white shadow md:-left-[2.6rem]"
                  style={{ background: color }}
                  aria-hidden
                />
                <article
                  className="rounded-2xl border bg-white/90 p-5 shadow-[0_12px_32px_rgba(6,47,115,0.08)] backdrop-blur-sm"
                  style={{ borderColor: `${color}33` }}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="display rounded-lg px-2.5 py-1 text-xs font-bold tracking-wide text-white"
                      style={{ background: color }}
                    >
                      {item.statusLabel}
                    </span>
                  </div>
                  <h2 className="display mt-3 text-xl font-bold text-[#062f73]">{item.title}</h2>
                  <FormattedText text={item.description} className="mt-2 text-sm leading-7 text-slate-700" />
                  {item.startAtLabel ? (
                    <p className="mt-3 text-xs font-medium text-slate-500">Bắt đầu: {item.startAtLabel}</p>
                  ) : null}
                  {item.endAtLabel ? (
                    <p className="text-xs font-medium text-slate-500">Kết thúc: {item.endAtLabel}</p>
                  ) : null}
                </article>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
