import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { LANDING_ASSETS } from "@/config/landing-assets";

export type FinalistShowcaseItem = {
  id: string;
  slug: string;
  seed: number | null;
  displayName: string;
  institutionPublic: string | null;
  teamImageUrl?: string | null;
};

const CARD_THEMES = [
  { ring: "ring-[#4285f4]/25", seedBg: "bg-[#4285f4]", gradient: "from-[#e8f0fe] to-white" },
  { ring: "ring-[#db4437]/25", seedBg: "bg-[#db4437]", gradient: "from-[#fce8e6] to-white" },
  { ring: "ring-[#f4b400]/30", seedBg: "bg-[#f4b400]", gradient: "from-[#fef7e0] to-white" },
  { ring: "ring-[#0f9d58]/25", seedBg: "bg-[#0f9d58]", gradient: "from-[#e6f4ea] to-white" },
] as const;

function TeamImage({
  name,
  url,
  gradient,
}: {
  name: string;
  url?: string | null;
  gradient: string;
}) {
  if (url) {
    return (
      <div className={`absolute inset-0 bg-gradient-to-br ${gradient}`}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" className="h-full w-full object-contain object-center p-2" loading="lazy" />
      </div>
    );
  }
  const initial = name.trim().charAt(0).toUpperCase() || "?";
  return (
    <div
      className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${gradient} text-4xl font-bold text-[#062f73]/40`}
      aria-hidden
    >
      {initial}
    </div>
  );
}

export function FinalistShowcaseCard({ item, index }: { item: FinalistShowcaseItem; index: number }) {
  const theme = CARD_THEMES[index % CARD_THEMES.length];
  const seedLabel = item.seed != null ? `Seed ${item.seed}` : "Seed —";
  const href = `/finalists/${item.slug}`;

  return (
    <Link
      href={href}
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl bg-gradient-to-br ${theme.gradient} shadow-[0_8px_30px_rgba(6,47,115,0.08)] ring-1 ${theme.ring} transition duration-300 motion-safe:hover:-translate-y-1 motion-safe:hover:shadow-[0_16px_40px_rgba(6,47,115,0.14)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4285f4]`}
    >
      <div className="pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-white/40 blur-2xl" />
      <div className="relative aspect-[16/10] w-full overflow-hidden border-b border-white/50">
        <TeamImage name={item.displayName} url={item.teamImageUrl} gradient={theme.gradient} />
        <span
          className={`absolute left-3 top-3 display inline-flex rounded-full px-3 py-1 text-xs font-bold tracking-wide text-white shadow-sm ${theme.seedBg}`}
        >
          {seedLabel}
        </span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <h2 className="display text-[clamp(1.05rem,1.4vw,1.35rem)] font-bold leading-snug text-[#062f73]">
            {item.displayName}
          </h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt=""
            src={LANDING_ASSETS.badgeTech}
            className="h-4 w-6 shrink-0 opacity-40 transition group-hover:opacity-70"
            aria-hidden
          />
        </div>
        {item.institutionPublic ? (
          <p className="mt-2 flex-1 text-sm leading-relaxed text-[#1a73e8]/90">{item.institutionPublic}</p>
        ) : (
          <p className="mt-2 flex-1 text-sm text-slate-500">Đơn vị sẽ được cập nhật.</p>
        )}
        <p className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-[#062f73] group-hover:text-[#1a73e8]">
          Xem hồ sơ đội
          <ArrowUpRight className="h-4 w-4 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
        </p>
      </div>
    </Link>
  );
}
