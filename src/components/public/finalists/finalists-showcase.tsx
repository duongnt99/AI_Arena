import Image from "next/image";
import Link from "next/link";
import { CalendarDays, MapPin, Sparkles } from "lucide-react";
import { LandingBackground } from "@/components/public/landing/landing-background";
import { LANDING_ASSETS } from "@/config/landing-assets";
import type { FinalsShowcaseMeta } from "@/lib/finals-showcase-meta";
import { FinalistShowcaseCard, type FinalistShowcaseItem } from "./finalist-showcase-card";

export function FinalistsShowcase({
  items,
  publicationEnabled,
  meta,
}: {
  items: FinalistShowcaseItem[];
  publicationEnabled: boolean;
  meta: FinalsShowcaseMeta;
}) {
  const showGrid = publicationEnabled && items.length > 0;

  return (
    <div className="landing-shell relative isolate min-h-screen overflow-hidden bg-[#fcf9f8]">
      <LandingBackground />
      <div className="landing-grid relative z-10 pb-16">
        <section className="relative mx-auto max-w-[1200px] px-5 pt-10 md:px-8 md:pt-14">
          <div className="flex flex-col items-center text-center">
            <div className="relative mb-6 flex items-center justify-center">
              <div
                className="absolute h-28 w-28 rounded-full bg-gradient-to-br from-[#4285f4]/20 via-[#f4b400]/15 to-[#db4437]/15 blur-2xl"
                aria-hidden
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt=""
                src={LANDING_ASSETS.overlaySvg}
                className="relative h-16 w-16 opacity-30 md:h-20 md:w-20"
                aria-hidden
              />
            </div>
            <p className="display text-sm font-bold tracking-[0.35em] text-[#1a73e8] md:text-base">
              AI ARENA VIET NAM 2026
            </p>
            <h1 className="display mt-3 bg-gradient-to-r from-[#062f73] via-[#1a73e8] to-[#db4437] bg-clip-text text-[clamp(2.25rem,6vw,3.75rem)] font-extrabold leading-none tracking-tight text-transparent">
              TOP 8 FINALISTS
            </h1>
            <p className="mt-5 max-w-2xl text-[clamp(15px,1.35vw,18px)] leading-8 text-[#062f73]/90">
              Chúc mừng 8 đội xuất sắc đã vượt qua vòng tuyển chọn và chính thức bước vào{" "}
              <strong className="font-bold text-[#1a73e8]">Vòng Chung kết</strong> AI Arena Viet Nam 2026.
            </p>
            <div className="mt-6 hidden items-center gap-3 md:flex" aria-hidden>
              <Image src={LANDING_ASSETS.heroHeadline} alt="" width={280} height={36} className="h-8 w-auto opacity-80" />
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-[1200px] px-5 md:px-8" aria-labelledby="finalists-grid-heading">
          <h2 id="finalists-grid-heading" className="sr-only">Danh sách đội vào chung kết</h2>
          {showGrid ? (
            <>
              <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {items.map((item, index) => (
                  <li key={item.id} className="motion-safe:animate-[fadeUp_0.5s_ease-out_both]" style={{ animationDelay: `${index * 60}ms` }}>
                    <FinalistShowcaseCard item={item} index={index} />
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="mx-auto max-w-xl py-8 md:py-12">
              <div
                className="rounded-3xl border border-[#4285f4]/20 bg-white/85 px-8 py-12 text-center shadow-[0_20px_50px_-20px_rgba(6,47,115,0.2)] backdrop-blur-sm"
                role="status"
              >
                <Sparkles className="mx-auto h-10 w-10 text-[#f4b400]" aria-hidden />
                <p className="display mt-4 text-2xl font-bold text-[#062f73]">
                  Danh sách Chung kết sẽ sớm được công bố
                </p>
                <p className="mt-3 text-sm leading-7 text-slate-600">
                  Ban Tổ chức đang hoàn tất thủ tục công bố. Vui lòng theo dõi website và mục thông báo trong tài khoản
                  thí sinh.
                </p>
              </div>
            </div>
          )}
        </section>

        <section className="mx-auto mt-14 max-w-[960px] px-5 md:mt-20 md:px-8">
          <div
            className="relative overflow-hidden rounded-3xl border border-white/60 bg-gradient-to-br from-[#e8f0fe] via-white to-[#fef7e0] px-6 py-10 text-center shadow-[0_16px_48px_rgba(66,133,244,0.12)] md:px-12 md:py-12"
          >
            <div className="absolute inset-0 bg-[linear-gradient(rgba(66,133,244,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(66,133,244,0.06)_1px,transparent_1px)] bg-[size:28px_28px] opacity-60" aria-hidden />
            <div className="relative">
              <h2 className="display text-[clamp(1.5rem,3vw,2rem)] font-extrabold text-[#062f73]">
                Hẹn gặp tại Vòng Chung kết
              </h2>
              <div className="mt-6 flex flex-col items-center gap-3 text-[#062f73]/90 md:flex-row md:justify-center md:gap-8">
                <p className="inline-flex items-center gap-2 text-sm font-semibold md:text-base">
                  <CalendarDays className="h-5 w-5 text-[#1a73e8]" aria-hidden />
                  {meta.dateLabel}
                </p>
                <p className="inline-flex max-w-md items-start gap-2 text-left text-sm md:text-base">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[#db4437]" aria-hidden />
                  <span>{meta.venueLine}</span>
                </p>
              </div>
              <Link
                href={meta.scheduleHref}
                className="mt-8 inline-flex items-center justify-center rounded-full bg-[#4285F4] px-8 py-3.5 text-lg font-extrabold tracking-wide text-white shadow-[0_4px_14px_rgba(66,133,244,0.35)] transition hover:bg-[#2f72df]"
              >
                Xem lịch thi đấu
              </Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
