import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import {
  AIVORTEX_PHOTOS,
  AIVORTEX_STORY,
  AIVORTEX_STORY_HREF,
  type AivortexPhoto,
} from "@/config/aivortex-singapore";

function StoryPhoto({
  photo,
  sizes,
  className,
  imageClassName = "",
}: {
  photo: AivortexPhoto;
  sizes: string;
  className: string;
  imageClassName?: string;
}) {
  return (
    <figure className="m-0 flex min-w-0 flex-col">
      <div className={`relative w-full overflow-hidden rounded-2xl bg-[#e8f0fe] ${className}`}>
        <Image src={photo.src} alt={photo.alt} fill sizes={sizes} className={`object-cover ${imageClassName}`} />
      </div>
      <figcaption className="mt-2 text-[13px] leading-5 text-[#475569]">{photo.caption}</figcaption>
    </figure>
  );
}

export function LandingChampionStory() {
  return (
    <section
      id="aivortex-singapore"
      className="relative z-[1] scroll-mt-24 px-5 py-8 md:px-[clamp(16px,5.2vw,95px)] md:py-12"
      aria-labelledby="landing-champion-story-heading"
    >
      <article className="mx-auto max-w-[1200px] overflow-hidden rounded-3xl border border-[#4285f4]/15 bg-white/90 p-5 shadow-[0_12px_40px_-12px_rgba(6,47,115,0.18)] backdrop-blur-sm md:p-8 lg:p-10">
        <header className="mx-auto flex max-w-3xl flex-col items-center gap-3 text-center">
          <p className="display inline-flex items-center gap-2 rounded-full border border-[#f4b400]/50 bg-[#fef7e0] px-4 py-1.5 text-[13px] font-bold text-[#7a4300]">
            <Trophy className="h-4 w-4 shrink-0" aria-hidden />
            Quán quân AI Arena Viet Nam 2026
          </p>
          <h2
            id="landing-champion-story-heading"
            className="display text-balance text-[clamp(1.5rem,3vw,2.25rem)] font-extrabold leading-[1.25] tracking-[-0.02em] text-[#062f73]"
          >
            {AIVORTEX_STORY.title}
          </h2>
        </header>

        <div className="mt-7 grid gap-5 md:mt-9 md:grid-cols-[2fr_1fr]">
          <StoryPhoto
            photo={AIVORTEX_PHOTOS.lobby}
            sizes="(max-width: 767px) 92vw, 740px"
            className="aspect-[4/3] md:aspect-auto md:h-[clamp(300px,38vw,480px)]"
            imageClassName="object-[50%_70%]"
          />
          <StoryPhoto
            photo={AIVORTEX_PHOTOS.marina}
            sizes="(max-width: 767px) 92vw, 370px"
            className="aspect-[4/5] md:aspect-auto md:h-[clamp(300px,38vw,480px)]"
            imageClassName="object-[50%_85%]"
          />
        </div>

        <div className="mt-7 grid items-center gap-8 lg:mt-9 lg:grid-cols-2 lg:gap-10">
          <div>
            <p className="text-[15px] leading-7 text-[#424753] md:text-base md:leading-8">{AIVORTEX_STORY.lead}</p>
            <blockquote className="m-0 mt-5">
              <p className="display text-balance text-[clamp(1.25rem,2vw,1.6rem)] font-extrabold leading-snug text-[#1a73e8]">
                “{AIVORTEX_STORY.quote}”
              </p>
              <footer className="mt-1.5 text-sm text-[#475569]">{AIVORTEX_STORY.quoteSource}</footer>
            </blockquote>
            <Link
              href={AIVORTEX_STORY_HREF}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#1a73e8] px-6 py-3 text-base font-extrabold text-white no-underline transition hover:bg-[#1765cc]"
            >
              Đọc toàn bộ bài viết
              <ArrowRight className="h-5 w-5 shrink-0" aria-hidden />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 md:gap-5">
            <StoryPhoto
              photo={AIVORTEX_PHOTOS.entrance}
              sizes="(max-width: 1023px) 46vw, 270px"
              className="aspect-[3/2]"
              imageClassName="object-[50%_70%]"
            />
            <StoryPhoto
              photo={AIVORTEX_PHOTOS.pantry}
              sizes="(max-width: 1023px) 46vw, 270px"
              className="aspect-[3/2]"
            />
          </div>
        </div>
      </article>
    </section>
  );
}
