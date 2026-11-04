import { ExternalLink, PlayCircle } from "lucide-react";

/** Official competition livestream on YouTube (landing embed). */
export const LANDING_LIVESTREAM_YOUTUBE_ID = "05LIh3SINps";
export const LANDING_LIVESTREAM_YOUTUBE_URL = `https://www.youtube.com/watch?v=${LANDING_LIVESTREAM_YOUTUBE_ID}`;
export const LANDING_LIVESTREAM_EMBED_URL = `https://www.youtube-nocookie.com/embed/${LANDING_LIVESTREAM_YOUTUBE_ID}?rel=0&modestbranding=1`;

export function LandingLivestream() {
  return (
    <section
      id="livestream"
      className="relative z-[1] scroll-mt-24 px-5 pb-4 pt-2 md:px-[clamp(16px,5.2vw,95px)] md:pb-6 md:pt-0"
      aria-labelledby="landing-livestream-heading"
    >
      <div className="mx-auto max-w-[900px]">
        <article className="overflow-hidden rounded-3xl border border-[#4285f4]/15 bg-white/90 p-6 shadow-[0_12px_40px_-12px_rgba(6,47,115,0.18)] backdrop-blur-sm md:p-8">
          <div className="flex flex-col items-center gap-2 text-center">
            <p className="display text-xs font-bold uppercase tracking-[0.22em] text-[#1a73e8]">
              AI Arena Viet Nam 2026
            </p>
            <h2
              id="landing-livestream-heading"
              className="display flex items-center justify-center gap-2 text-[clamp(1.35rem,2.4vw,1.75rem)] font-extrabold text-[#062f73]"
            >
              <PlayCircle className="h-7 w-7 shrink-0 text-[#db4437]" aria-hidden />
              Livestream cuộc thi
            </h2>
            <p className="max-w-lg text-sm leading-6 text-[#475569] md:text-[15px]">
              Theo dõi trực tiếp các hoạt động và điểm nhấn của cuộc thi trên kênh YouTube chính thức.
            </p>
          </div>

          <div className="mx-auto mt-6 w-full max-w-[720px]">
            <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-[#e2e8f0] bg-[#0f172a] shadow-inner">
              <iframe
                title="Livestream cuộc thi AI Arena Viet Nam 2026"
                src={LANDING_LIVESTREAM_EMBED_URL}
                className="absolute inset-0 h-full w-full"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                loading="lazy"
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          </div>

          <div className="mt-6 flex justify-center">
            <a
              href={LANDING_LIVESTREAM_YOUTUBE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-full border border-[#db4437]/30 bg-[#fff5f5] px-6 py-3 text-base font-extrabold text-[#db4437] no-underline transition hover:border-[#db4437] hover:bg-[#ffecec]"
            >
              Xem trên YouTube
              <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
            </a>
          </div>
        </article>
      </div>
    </section>
  );
}
