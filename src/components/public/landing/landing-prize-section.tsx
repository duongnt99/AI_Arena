import type { CSSProperties } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Award,
  Backpack,
  Coffee,
  Gift,
  GraduationCap,
  Laptop,
  Lightbulb,
  Medal,
  Plane,
  Shirt,
  Sparkles,
  Trophy,
  Users,
} from "lucide-react";
import type {
  LandingPrizeContent,
  PrizeAward,
  PrizeAwardVariant,
  PrizeBenefitItem,
  PrizeGiftItem,
} from "@/config/landing-prizes";
import { sortAwardsForDisplay } from "@/config/landing-prizes";

type AwardVisual = {
  icon: LucideIcon;
  accent: string;
  accentBg: string;
  accentRing: string;
  watermark?: string;
};

const AWARD_VISUALS: Record<PrizeAwardVariant, AwardVisual> = {
  champion: {
    icon: Trophy,
    accent: "#1a73e8",
    accentBg: "#e8f0fe",
    accentRing: "rgba(66,133,244,0.22)",
    watermark: "01",
  },
  second: {
    icon: Medal,
    accent: "#b06000",
    accentBg: "#fef7e0",
    accentRing: "rgba(176,96,0,0.18)",
    watermark: "02",
  },
  third: {
    icon: Medal,
    accent: "#137333",
    accentBg: "#e6f4ea",
    accentRing: "rgba(19,115,51,0.18)",
    watermark: "03",
  },
  innovation: {
    icon: Lightbulb,
    accent: "#6b4eff",
    accentBg: "#f0ebff",
    accentRing: "rgba(107,78,255,0.2)",
  },
  generic: {
    icon: Award,
    accent: "#5f6368",
    accentBg: "#f1f3f4",
    accentRing: "rgba(95,99,104,0.18)",
  },
};

const GIFT_ICONS: LucideIcon[] = [Shirt, Backpack, Coffee, Laptop];

const CHAMPION_BENEFIT_ICONS: LucideIcon[] = [Award, Award, Sparkles, GraduationCap, Plane];

function championBenefitIcon(index: number): LucideIcon {
  return CHAMPION_BENEFIT_ICONS[index] ?? Award;
}

function supportingBenefitIcon(variant: PrizeAwardVariant): LucideIcon {
  if (variant === "innovation") return Sparkles;
  return Sparkles;
}

function BenefitText({ text }: { text: string }) {
  return <span className="text-sm leading-6 text-[#424753]">{text}</span>;
}

function BenefitRow({
  icon: Icon,
  benefit,
  accent,
}: {
  icon: LucideIcon;
  benefit: PrizeBenefitItem;
  accent: string;
}) {
  return (
    <div className="flex gap-3 rounded-2xl border border-transparent bg-white/50 px-1 py-1 transition-colors duration-200 hover:border-black/[0.05] hover:bg-white/80 motion-reduce:transition-none">
      <span
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-black/[0.06] bg-white shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
        style={{ color: accent }}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <BenefitText text={benefit.text} />
        {benefit.children && benefit.children.length > 0 ? (
          <ul className="mt-2 space-y-1.5 border-l border-black/[0.08] pl-3">
            {benefit.children.map((child, index) => (
              <li key={`${child.text}-${index}`} className="text-sm leading-6 text-[#5f6368]">
                {child.text}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function ChampionCard({ award }: { award: PrizeAward }) {
  const visual = AWARD_VISUALS.champion;
  const Icon = visual.icon;

  return (
    <article
      className={[
        "group relative overflow-hidden rounded-[32px] border border-[#4285F4]/25 bg-white/90 backdrop-blur-md",
        "shadow-[0_16px_40px_-16px_rgba(26,115,232,0.28),inset_0_1px_0_rgba(255,255,255,0.95)]",
        "transition-[transform,box-shadow,border-color] duration-300 motion-reduce:transition-none",
        "hover:-translate-y-[3px] hover:shadow-[0_22px_48px_-18px_rgba(26,115,232,0.32)] motion-reduce:hover:translate-y-0",
      ].join(" ")}
    >
      <div
        className="pointer-events-none absolute inset-0 rounded-[32px] ring-1 ring-inset ring-[#4285F4]/15"
        aria-hidden
      />
      <div
        className="pointer-events-none absolute -right-4 -top-6 select-none font-extrabold leading-none text-[#1c1b1b]/[0.04] text-[7.5rem]"
        aria-hidden
      >
        {visual.watermark}
      </div>
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-28 w-[70%] -translate-x-1/2 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(66,133,244,0.14)_0%,transparent_72%)] blur-2xl"
        aria-hidden
      />

      <div className="relative grid gap-6 p-7 md:p-8 lg:grid-cols-[minmax(0,280px)_1fr] lg:gap-8">
        <div className="flex flex-col justify-center">
          <div className="flex items-center gap-3">
            <span
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-black/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
              style={{ background: visual.accentBg, color: visual.accent }}
            >
              <Icon className="h-6 w-6" aria-hidden />
            </span>
            <div>
              <span
                className="inline-flex rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em]"
                style={{
                  color: visual.accent,
                  background: visual.accentBg,
                  borderColor: visual.accentRing,
                }}
              >
                {award.title}
              </span>
              <h3 className="display mt-2 text-2xl font-bold text-[#1c1b1b] md:text-[1.75rem]">
                {award.title}
              </h3>
            </div>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          {award.benefits.map((benefit, index) => (
            <BenefitRow
              key={`${award.key}-${index}`}
              icon={championBenefitIcon(index)}
              benefit={benefit}
              accent={visual.accent}
            />
          ))}
        </div>
      </div>
    </article>
  );
}

function SupportingAwardCard({ award }: { award: PrizeAward }) {
  const visual = AWARD_VISUALS[award.variant] ?? AWARD_VISUALS.generic;
  const Icon = visual.icon;

  return (
    <article
      className={[
        "group relative flex h-full flex-col overflow-hidden rounded-[28px] border border-black/[0.08] bg-white/88 px-6 py-7 backdrop-blur-md",
        "shadow-[0_12px_32px_-12px_rgba(66,133,244,0.18)]",
        "transition-[transform,box-shadow,border-color] duration-300 motion-reduce:transition-none",
        "hover:-translate-y-[3px] hover:shadow-[0_18px_40px_-14px_rgba(66,133,244,0.22)] motion-reduce:hover:translate-y-0",
        award.variant === "innovation"
          ? "border-[#6b4eff]/20 bg-gradient-to-br from-white via-white to-[#f7f4ff]"
          : "",
      ].join(" ")}
      style={
        award.variant === "innovation"
          ? ({ boxShadow: "0 14px 36px -16px rgba(107,78,255,0.18)" } as CSSProperties)
          : undefined
      }
    >
      {visual.watermark ? (
        <div
          className="pointer-events-none absolute -right-2 -top-4 select-none font-extrabold leading-none text-[#1c1b1b]/[0.04] text-[5.5rem]"
          aria-hidden
        >
          {visual.watermark}
        </div>
      ) : null}

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-black/[0.05] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
            style={{ background: visual.accentBg, color: visual.accent }}
          >
            <Icon className="h-5 w-5" aria-hidden />
          </span>
          <h3 className="display text-xl font-bold text-[#1c1b1b]">{award.title}</h3>
        </div>
        <span
          className="rounded-full border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em]"
          style={{ color: visual.accent, background: visual.accentBg, borderColor: visual.accentRing }}
        >
          {award.title}
        </span>
      </div>

      <div className="relative mt-5 space-y-2.5">
        {award.benefits.map((benefit, index) => (
          <BenefitRow
            key={`${award.key}-${index}`}
            icon={supportingBenefitIcon(award.variant)}
            benefit={benefit}
            accent={visual.accent}
          />
        ))}
      </div>
    </article>
  );
}

function GiftTile({ label, icon: Icon }: PrizeGiftItem & { icon: LucideIcon }) {
  return (
    <div
      className="flex items-center gap-2.5 rounded-2xl border border-[#4285F4]/10 bg-[#f8fafc]/90 px-3 py-2.5 text-sm text-[#424753] transition-colors duration-200 hover:border-[#4285F4]/25 hover:bg-[#e8f0fe]/40 motion-reduce:transition-none"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white text-[#1a73e8] shadow-[inset_0_1px_0_rgba(255,255,255,0.95)]">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="font-medium text-[#1c1b1b]">{label}</span>
    </div>
  );
}

function FinalistPanel({ content }: { content: LandingPrizeContent["finalistSection"] }) {
  return (
    <article
      className="overflow-hidden rounded-[32px] border border-black/[0.08] bg-white/85 shadow-[0_14px_36px_-16px_rgba(66,133,244,0.16)] backdrop-blur-md"
    >
      <div className="border-b border-black/[0.06] px-6 py-5 md:px-8">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#e8f0fe] text-[#1a73e8]">
            <Gift className="h-5 w-5" aria-hidden />
          </span>
          <h3 className="display text-xl font-bold text-[#1c1b1b] md:text-[1.35rem]">{content.title}</h3>
        </div>
      </div>

      <div className="grid gap-6 px-6 py-6 md:grid-cols-2 md:gap-8 md:px-8 md:py-7">
        <div>
          <p className="font-bold text-[#1c1b1b]">{content.giftSetTitle}</p>
          {content.giftItems.length > 0 ? (
            <div className="mt-4 grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2">
              {content.giftItems.map((item, index) => (
                <GiftTile
                  key={`${item.label}-${index}`}
                  label={item.label}
                  icon={GIFT_ICONS[index % GIFT_ICONS.length]}
                />
              ))}
            </div>
          ) : null}
        </div>

        <div className="space-y-4">
          {content.benefits.map((benefit, index) => (
            <div
              key={`${benefit.text}-${index}`}
              className="relative overflow-hidden rounded-[24px] border border-[#4285F4]/12 bg-gradient-to-br from-[#f8fbff] via-white to-[#e8f0fe]/70 px-5 py-5 md:px-6 md:py-6"
            >
              <div className="relative flex items-start gap-4">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#4285F4]/15 bg-white text-[#1a73e8] shadow-[0_8px_20px_-12px_rgba(66,133,244,0.35)]">
                  {index === 0 ? (
                    <Users className="h-5 w-5" aria-hidden />
                  ) : (
                    <Gift className="h-5 w-5" aria-hidden />
                  )}
                </span>
                <div className="min-w-0">
                  <BenefitText text={benefit.text} />
                  {benefit.children && benefit.children.length > 0 ? (
                    <ul className="mt-2 space-y-1.5 border-l border-black/[0.08] pl-3">
                      {benefit.children.map((child, childIndex) => (
                        <li key={`${child.text}-${childIndex}`} className="text-sm leading-6 text-[#5f6368]">
                          {child.text}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </article>
  );
}

function GenericAwardCard({ award }: { award: PrizeAward }) {
  return <SupportingAwardCard award={{ ...award, variant: "generic" }} />;
}

export function LandingPrizeSection({ content }: { content: LandingPrizeContent }) {
  const sortedAwards = sortAwardsForDisplay(content.awards);
  const champion = sortedAwards.find((award) => award.variant === "champion");
  const supporting = sortedAwards.filter((award) =>
    award.variant === "second" || award.variant === "third" || award.variant === "innovation",
  );
  const genericAwards = sortedAwards.filter((award) => award.variant === "generic");

  return (
    <section
      id="co-cau-giai-thuong"
      className="relative z-[1] scroll-mt-24 overflow-hidden px-5 py-11 md:px-[clamp(16px,5.2vw,80px)] md:py-14"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-24 mx-auto h-[520px] max-w-5xl bg-[radial-gradient(ellipse_at_center,rgba(66,133,244,0.1)_0%,rgba(251,188,4,0.04)_38%,transparent_72%)]"
        aria-hidden
      />

      <div className="relative mx-auto max-w-[1368px]">
        <header className="mx-auto mb-10 max-w-3xl text-center md:mb-12">
          <p
            className="mb-3 inline-flex items-center rounded-full border border-[#4285F4]/15 bg-white/70 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[#1a73e8] shadow-[inset_0_1px_0_rgba(255,255,255,0.9)]"
          >
            {content.sectionBadge}
          </p>
          <h2 className="display text-[clamp(1.35rem,2.4vw,2.5rem)] font-bold leading-[1.25] tracking-[-0.56px] text-[#424753]">
            {content.sectionTitle}
          </h2>
        </header>

        <div className="space-y-5 md:space-y-6">
          {champion ? <ChampionCard award={champion} /> : null}

          {supporting.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {supporting.map((award) => (
                <SupportingAwardCard key={award.key} award={award} />
              ))}
            </div>
          ) : null}

          {genericAwards.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {genericAwards.map((award) => (
                <GenericAwardCard key={award.key} award={award} />
              ))}
            </div>
          ) : null}

          <FinalistPanel content={content.finalistSection} />
        </div>
      </div>
    </section>
  );
}
