import type { LucideIcon } from "lucide-react";
import { Code2, Eye, Mic, Presentation, Sparkles, Trophy } from "lucide-react";
import Link from "next/link";
import type {
  FinalFormatAccentKey,
  FinalFormatIconKey,
  FinalFormatStage,
  LandingFinalFormat,
} from "@/config/landing-final-format";

export type LandingCriterion = {
  id: string;
  weight: string;
  title: string;
  description: string;
  color: string;
  bgLight: string;
};

type StageVisual = {
  icon: LucideIcon;
  accent: string;
  accentBg: string;
  accentRing: string;
};

const ICONS: Record<FinalFormatIconKey, LucideIcon> = {
  eye: Eye,
  code: Code2,
  presentation: Presentation,
  sparkles: Sparkles,
  trophy: Trophy,
  mic: Mic,
};

const ACCENTS: Record<FinalFormatAccentKey, StageVisual> = {
  blue: {
    icon: Eye,
    accent: "#1a73e8",
    accentBg: "#e8f0fe",
    accentRing: "rgba(26,115,232,0.2)",
  },
  purple: {
    icon: Code2,
    accent: "#6b4eff",
    accentBg: "#f0ebff",
    accentRing: "rgba(107,78,255,0.2)",
  },
  gold: {
    icon: Presentation,
    accent: "#b06000",
    accentBg: "#fef7e0",
    accentRing: "rgba(176,96,0,0.18)",
  },
  green: {
    icon: Sparkles,
    accent: "#0f9d58",
    accentBg: "#e6f4ea",
    accentRing: "rgba(15,157,88,0.2)",
  },
  red: {
    icon: Trophy,
    accent: "#db4437",
    accentBg: "#fce8e6",
    accentRing: "rgba(219,68,55,0.2)",
  },
};

const CRITERIA_ACCENTS = [
  { color: "#1a73e8", bgLight: "#e8f0fe" },
  { color: "#b06000", bgLight: "#fef7e0" },
  { color: "#137333", bgLight: "#e6f4ea" },
];

function resolveStageVisual(stage: FinalFormatStage, index: number): StageVisual {
  const accent = ACCENTS[stage.accent ?? "blue"] ?? ACCENTS.blue;
  const Icon = ICONS[stage.icon ?? "eye"] ?? ICONS.eye;
  return { ...accent, icon: Icon };
}

function StageCard({ stage, step, visual }: { stage: FinalFormatStage; step: string; visual: StageVisual }) {
  const Icon = visual.icon;

  return (
    <article
      className="flex h-full flex-col rounded-[32px] border border-black/[0.06] bg-white/88 p-6 shadow-[0_18px_40px_0_rgba(66,133,244,0.08)] backdrop-blur-lg transition duration-300 motion-reduce:transition-none hover:-translate-y-1 motion-reduce:hover:translate-y-0 md:p-7"
      style={{
        boxShadow: `0 18px 40px 0 ${visual.accentRing}`,
      }}
    >
      <div className="mb-5 flex items-start justify-between gap-4">
        <span
          className="display rounded-2xl px-3 py-1 text-sm font-extrabold tracking-[0.08em]"
          style={{ color: visual.accent, background: visual.accentBg }}
        >
          {step}
        </span>
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl shadow-inner"
          style={{ background: visual.accentBg, color: visual.accent }}
          aria-hidden="true"
        >
          <Icon className="h-5 w-5" strokeWidth={2.1} />
        </span>
      </div>

      <div className="mb-4 space-y-1">
        <h3 className="display m-0 text-xl font-bold leading-tight text-[#1c1b1b] md:text-[1.35rem]">
          {stage.title}
        </h3>
        {stage.subtitle ? (
          <p className="m-0 text-sm font-medium text-[#5f6368]">{stage.subtitle}</p>
        ) : null}
      </div>

      <ul className="m-0 flex flex-1 list-none flex-col gap-3 p-0">
        {stage.items.map((item, index) => (
          <li key={`${stage.id}-item-${index}`} className="flex gap-3 text-sm leading-6 text-[#424753]">
            <span
              className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full"
              style={{ background: visual.accent }}
              aria-hidden="true"
            />
            <span className="text-justify">{item.text}</span>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function LandingFinalSection({
  format,
  criteria,
}: {
  format: LandingFinalFormat;
  criteria: LandingCriterion[];
}) {
  const stages = format.stages;

  const titleClassName =
    "display mb-12 text-center text-[clamp(18px,2.6vw,40px)] font-bold leading-[56px] tracking-[-0.56px] text-[#424753]";

  return (
    <section
      id="tieu-chi"
      className="landing-final-section relative z-[1] scroll-mt-24 px-5 py-11 md:px-[clamp(16px,5.2vw,80px)] md:pb-20"
    >
      <div
        className="pointer-events-none absolute inset-x-0 top-8 mx-auto h-[min(520px,70%)] max-w-[1200px] opacity-60"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(66,133,244,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(66,133,244,0.05) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage: "radial-gradient(ellipse at center, black 35%, transparent 80%)",
        }}
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-[1368px]">
        {format.titleLink ? (
          <h2 className={titleClassName}>
            <Link href={format.titleLink} className="underline decoration-[#1a73e8]/40 underline-offset-4 hover:text-[#1a73e8]">
              {format.title}
            </Link>
          </h2>
        ) : (
          <h2 className={titleClassName}>{format.title}</h2>
        )}

        <div className="mb-[72px] flex flex-wrap justify-center gap-4 lg:gap-5">
          {stages.map((stage, index) => {
            const visual = resolveStageVisual(stage, index);
            const step = String(index + 1).padStart(2, "0");
            return (
              <div
                key={stage.id}
                className="w-full sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.85rem)] lg:max-w-[420px]"
              >
                <StageCard stage={stage} step={step} visual={visual} />
              </div>
            );
          })}
        </div>

        <h3 className="display mb-8 text-center text-[clamp(18px,2.1vw,32px)] font-bold leading-[56px] tracking-[-0.56px] text-[#424753]">
          Cách tính điểm
        </h3>

        <div className="grid gap-6 md:grid-cols-3">
          {criteria.map((criterion, index) => {
            const accent = CRITERIA_ACCENTS[index % CRITERIA_ACCENTS.length];
            const color = criterion.color || accent.color;
            const bgLight = criterion.bgLight || accent.bgLight;
            return (
              <article
                key={criterion.id}
                className="flex flex-col gap-3 rounded-3xl border border-black/[0.08] border-t-4 bg-white/85 px-6 py-7 shadow-[0_10px_30px_0_rgba(66,133,244,0.06)] backdrop-blur-lg"
                style={{ borderTopColor: color }}
              >
                <div className="flex items-center justify-between gap-3">
                  <h4 className="display text-lg font-bold text-[#1c1b1b]">{criterion.title}</h4>
                  <span
                    className="display rounded-2xl px-3 py-1 text-base font-extrabold"
                    style={{ color, background: bgLight }}
                  >
                    {criterion.weight}%
                  </span>
                </div>
                <p className="m-0 text-justify text-sm leading-[22px] text-[#424753]">
                  {criterion.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
