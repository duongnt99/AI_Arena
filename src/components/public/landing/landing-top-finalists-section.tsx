import Link from "next/link";
import { ArrowRight, Sparkles } from "lucide-react";
import { FinalistShowcaseCard } from "@/components/public/finalists/finalist-showcase-card";
import type { PublicFinalistShowcaseItem } from "@/server/services/public-finalists-showcase-service";

export function LandingTopFinalistsSection({
  items,
  publicationEnabled,
}: {
  items: PublicFinalistShowcaseItem[];
  publicationEnabled: boolean;
}) {
  const visible = publicationEnabled && items.length > 0;

  return (
    <section
      id="top-8-finalists"
      className="relative z-[1] scroll-mt-24 px-5 py-12 md:px-[clamp(16px,5.2vw,80px)] md:py-16"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-full max-w-[1200px] opacity-50"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(66,133,244,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(66,133,244,0.06) 1px, transparent 1px)",
          backgroundSize: "42px 42px",
          maskImage: "linear-gradient(to bottom, black, transparent 95%)",
        }}
        aria-hidden
      />
      <div className="relative mx-auto max-w-[1200px] text-center">
        <p className="display text-sm font-bold tracking-[0.28em] text-[#1a73e8]">AI ARENA VIET NAM 2026</p>
        <h2 className="display mt-3 bg-gradient-to-r from-[#062f73] via-[#1a73e8] to-[#db4437] bg-clip-text text-[clamp(1.5rem,3.2vw,2.5rem)] font-extrabold text-transparent">
          TOP 8 ĐỘI VÀO VÒNG CHUNG KẾT
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-[#062f73]/85 md:text-base">
          Chúc mừng các đội xuất sắc đã chính thức bước vào Vòng Chung kết.
        </p>
      </div>

      {visible ? (
        <>
          <ul className="relative mx-auto mt-10 grid max-w-[1200px] grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((item, index) => (
              <li key={item.id}>
                <FinalistShowcaseCard
                  item={{
                    id: item.id,
                    slug: item.slug,
                    seed: item.seed,
                    displayName: item.displayName,
                    institutionPublic: item.institutionDisplay,
                    teamImageUrl: item.teamImageUrl,
                  }}
                  index={index}
                />
              </li>
            ))}
          </ul>
          <div className="relative mt-10 flex justify-center">
            <Link
              href="/finalists"
              className="inline-flex items-center gap-2 rounded-full bg-[#f4b400] px-8 py-3.5 text-lg font-extrabold text-[#062f73] shadow-[0_4px_14px_rgba(244,180,0,0.35)] transition hover:bg-[#e0a800]"
            >
              Xem danh sách Chung kết
              <ArrowRight className="h-5 w-5" aria-hidden />
            </Link>
          </div>
        </>
      ) : (
        <div className="relative mx-auto mt-10 max-w-xl rounded-3xl border border-[#4285f4]/20 bg-white/85 px-8 py-10 text-center shadow-lg backdrop-blur-sm">
          <Sparkles className="mx-auto h-9 w-9 text-[#f4b400]" aria-hidden />
          <p className="display mt-3 text-xl font-bold text-[#062f73]">Danh sách Chung kết sẽ sớm được công bố</p>
        </div>
      )}
    </section>
  );
}
