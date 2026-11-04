import { z } from "zod";

export const LANDING_FINAL_FORMAT_LIMITS = {
  SECTION_TITLE: 200,
  TITLE_LINK: 500,
  STAGE_TITLE: 200,
  STAGE_SUBTITLE: 200,
  ITEM_TEXT: 2000,
  MAX_ITEMS_PER_STAGE: 10,
  MAX_STAGES: 9,
  MIN_STAGES: 1,
} as const;

export const FINAL_FORMAT_STAGE_KEYS = ["challengeReveal", "sprintBuild", "pitching"] as const;

export type FinalFormatStageKey = (typeof FINAL_FORMAT_STAGE_KEYS)[number];

export const FINAL_FORMAT_STAGE_ORDER: FinalFormatStageKey[] = [...FINAL_FORMAT_STAGE_KEYS];

export const FINAL_FORMAT_ICON_KEYS = ["eye", "code", "presentation", "sparkles", "trophy", "mic"] as const;

export type FinalFormatIconKey = (typeof FINAL_FORMAT_ICON_KEYS)[number];

export const FINAL_FORMAT_ACCENT_KEYS = ["blue", "purple", "gold", "green", "red"] as const;

export type FinalFormatAccentKey = (typeof FINAL_FORMAT_ACCENT_KEYS)[number];

const LEGACY_STAGE_KEYS = new Set([
  "theVerdict",
  "onStageTwist",
  "sprint",
  "pitch",
  "verdict",
  "twist",
]);

export const finalFormatStageKeySchema = z.enum(FINAL_FORMAT_STAGE_KEYS);

export const finalFormatItemSchema = z.object({
  text: z.string().min(1).max(LANDING_FINAL_FORMAT_LIMITS.ITEM_TEXT),
});

export type FinalFormatItem = z.infer<typeof finalFormatItemSchema>;

export const finalFormatStageSchema = z.object({
  id: z.string().min(1).max(80),
  key: z.string().max(80).optional(),
  title: z.string().min(1).max(LANDING_FINAL_FORMAT_LIMITS.STAGE_TITLE),
  subtitle: z.string().max(LANDING_FINAL_FORMAT_LIMITS.STAGE_SUBTITLE),
  items: z.array(finalFormatItemSchema).min(1).max(LANDING_FINAL_FORMAT_LIMITS.MAX_ITEMS_PER_STAGE),
  icon: z.enum(FINAL_FORMAT_ICON_KEYS).optional(),
  accent: z.enum(FINAL_FORMAT_ACCENT_KEYS).optional(),
});

export type FinalFormatStage = z.infer<typeof finalFormatStageSchema>;

export const landingFinalFormatSchema = z.object({
  formatVersion: z.literal(2).optional(),
  title: z.string().min(1).max(LANDING_FINAL_FORMAT_LIMITS.SECTION_TITLE),
  titleLink: z.string().max(LANDING_FINAL_FORMAT_LIMITS.TITLE_LINK).optional(),
  stages: z
    .array(finalFormatStageSchema)
    .min(LANDING_FINAL_FORMAT_LIMITS.MIN_STAGES)
    .max(LANDING_FINAL_FORMAT_LIMITS.MAX_STAGES),
});

export type LandingFinalFormat = z.infer<typeof landingFinalFormatSchema>;

export const DEFAULT_LANDING_FINAL_FORMAT: LandingFinalFormat = {
  formatVersion: 2,
  title: "Thể thức vòng chung kết",
  stages: [
    {
      id: "challengeReveal",
      key: "challengeReveal",
      title: "Challenge Reveal",
      subtitle: "Công bố thử thách",
      icon: "eye",
      accent: "blue",
      items: [{ text: "BTC công bố đề bài cho 08 đội cùng thời điểm." }],
    },
    {
      id: "sprintBuild",
      key: "sprintBuild",
      title: "The Sprint / Build",
      subtitle: "Phân tích & Xây dựng",
      icon: "code",
      accent: "purple",
      items: [
        {
          text:
            "Các đội phân tích bài toán, xây dựng ý tưởng, nhập prompt và tạo proof of concept bằng công cụ được phép trong thời gian giới hạn.",
        },
        {
          text:
            "Thời lượng chính thức: dự kiến 45–60 phút cho 3 vòng: sáng tạo, tầm nhìn, khả năng triển khai. BTC sẽ thông báo chính thức trước Vòng Chung kết.",
        },
        {
          text:
            "Mục tiêu là tạo ra sản phẩm cuối cùng có thể demo được. Xây dựng backend và triển khai sản phẩm là một ưu điểm.",
        },
      ],
    },
    {
      id: "pitching",
      key: "pitching",
      title: "Pitching",
      subtitle: "Thuyết trình & Đánh giá",
      icon: "presentation",
      accent: "gold",
      items: [
        {
          text:
            "Ở mỗi vòng đấu, các đội có tối đa 120 giây để trình bày sản phẩm, cách tiếp cận, giá trị của giải pháp và hướng phát triển ở vòng tiếp theo.",
        },
        {
          text:
            "Mỗi giám khảo được hỏi tối đa 01 câu cho mỗi đội; thời lượng cụ thể do BTC điều phối theo tiến độ thực tế.",
        },
        {
          text:
            "Ban Giám khảo chấm điểm theo các tiêu chí đã công bố và xác định đội đi tiếp/đội thắng trận.",
        },
      ],
    },
  ],
};

const DEFAULT_ICON_BY_INDEX: FinalFormatIconKey[] = ["eye", "code", "presentation", "sparkles", "trophy", "mic"];
const DEFAULT_ACCENT_BY_INDEX: FinalFormatAccentKey[] = ["blue", "purple", "gold", "green", "red", "blue"];

function mergeStage(partial: Partial<FinalFormatStage> | undefined, fallback: FinalFormatStage): FinalFormatStage {
  const items =
    partial?.items && partial.items.length > 0
      ? partial.items
          .map((item) => ({ text: String(item?.text ?? "").trim() }))
          .filter((item) => item.text.length > 0)
      : fallback.items;

  return finalFormatStageSchema.parse({
    id: partial?.id?.trim() || fallback.id,
    key: partial?.key ?? fallback.key,
    title:
      typeof partial?.title === "string" && partial.title.trim() ? partial.title.trim() : fallback.title,
    subtitle:
      typeof partial?.subtitle === "string" ? partial.subtitle.trim() : fallback.subtitle,
    icon: partial?.icon ?? fallback.icon,
    accent: partial?.accent ?? fallback.accent,
    items: items.length > 0 ? items : fallback.items,
  });
}

export function getActiveFinalFormatStages(stages: FinalFormatStage[]): FinalFormatStage[] {
  const byKey = new Map<FinalFormatStageKey, FinalFormatStage>();
  for (const stage of stages) {
    const key = stage.key as FinalFormatStageKey | undefined;
    if (!key || LEGACY_STAGE_KEYS.has(key) || !FINAL_FORMAT_STAGE_KEYS.includes(key)) continue;
    byKey.set(key, stage);
  }

  return FINAL_FORMAT_STAGE_ORDER.map(
    (key) => byKey.get(key) ?? DEFAULT_LANDING_FINAL_FORMAT.stages.find((stage) => stage.key === key)!,
  );
}

function isDynamicFormat(record: Record<string, unknown>, stages: unknown[]): boolean {
  if (record.formatVersion === 2) return true;
  if (stages.length === 0) return false;

  const legacyStages = stages.filter((item) => item && typeof item === "object") as Partial<FinalFormatStage>[];
  const allKnownLegacyKeys =
    legacyStages.length > 0 &&
    legacyStages.every(
      (stage) => stage.key && FINAL_FORMAT_STAGE_KEYS.includes(stage.key as FinalFormatStageKey),
    );

  if (allKnownLegacyKeys && legacyStages.length <= 3) {
    return false;
  }

  return true;
}

function parseDynamicStages(stages: unknown[]): FinalFormatStage[] {
  const parsed: FinalFormatStage[] = [];
  for (const [index, item] of stages.entries()) {
    if (!item || typeof item !== "object") continue;
    const stage = item as Partial<FinalFormatStage>;
    if (stage.key && LEGACY_STAGE_KEYS.has(stage.key)) continue;
    const id = String(stage.id ?? stage.key ?? `stage-${index + 1}`).trim();
    if (!id) continue;
    parsed.push(
      finalFormatStageSchema.parse({
        id,
        key: stage.key,
        title: String(stage.title ?? "").trim() || `Giai đoạn ${index + 1}`,
        subtitle: String(stage.subtitle ?? "").trim(),
        items:
          Array.isArray(stage.items) && stage.items.length > 0
            ? stage.items
                .map((row) => ({ text: String((row as FinalFormatItem)?.text ?? "").trim() }))
                .filter((row) => row.text.length > 0)
            : [{ text: "Nội dung sẽ được cập nhật." }],
        icon: stage.icon ?? DEFAULT_ICON_BY_INDEX[index % DEFAULT_ICON_BY_INDEX.length],
        accent: stage.accent ?? DEFAULT_ACCENT_BY_INDEX[index % DEFAULT_ACCENT_BY_INDEX.length],
      }),
    );
  }
  if (parsed.length === 0) {
    return DEFAULT_LANDING_FINAL_FORMAT.stages;
  }
  return parsed;
}

function parseTitleLink(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return undefined;
    return trimmed;
  } catch {
    return undefined;
  }
}

export function parseLandingFinalFormat(value: unknown): LandingFinalFormat {
  if (!value || typeof value !== "object") {
    return landingFinalFormatSchema.parse(DEFAULT_LANDING_FINAL_FORMAT);
  }

  const record = value as Record<string, unknown>;
  const defaults = DEFAULT_LANDING_FINAL_FORMAT;
  const defaultStagesByKey = new Map(defaults.stages.map((stage) => [stage.key, stage]));
  const titleLink = parseTitleLink(record.titleLink);

  let stages = defaults.stages;
  if (Array.isArray(record.stages) && record.stages.length > 0) {
    if (isDynamicFormat(record, record.stages)) {
      stages = parseDynamicStages(record.stages);
    } else {
      const incomingByKey = new Map<FinalFormatStageKey, Partial<FinalFormatStage>>();
      for (const item of record.stages) {
        if (!item || typeof item !== "object") continue;
        const key = (item as Partial<FinalFormatStage>).key;
        if (!key || LEGACY_STAGE_KEYS.has(key) || !FINAL_FORMAT_STAGE_KEYS.includes(key as FinalFormatStageKey)) {
          continue;
        }
        incomingByKey.set(key as FinalFormatStageKey, item as Partial<FinalFormatStage>);
      }

      stages = FINAL_FORMAT_STAGE_ORDER.map((key) =>
        mergeStage(incomingByKey.get(key), defaultStagesByKey.get(key)!),
      );
    }
  }

  return landingFinalFormatSchema.parse({
    formatVersion: 2,
    title:
      typeof record.title === "string" && record.title.trim() ? record.title.trim() : defaults.title,
    titleLink,
    stages,
  });
}

export function normalizeLandingFinalFormat(value: LandingFinalFormat): LandingFinalFormat {
  const stagesSource =
    value.formatVersion === 2 || value.stages.some((stage) => stage.id)
      ? value.stages
      : getActiveFinalFormatStages(value.stages);

  const normalized = {
    formatVersion: 2 as const,
    title: value.title.trim(),
    titleLink: value.titleLink?.trim() || undefined,
    stages: stagesSource.map((stage, index) => ({
      ...stage,
      id: stage.id.trim() || stage.key || `stage-${index + 1}`,
      title: stage.title.trim(),
      subtitle: stage.subtitle.trim(),
      icon: stage.icon ?? DEFAULT_ICON_BY_INDEX[index % DEFAULT_ICON_BY_INDEX.length],
      accent: stage.accent ?? DEFAULT_ACCENT_BY_INDEX[index % DEFAULT_ACCENT_BY_INDEX.length],
      items: stage.items
        .map((item) => ({ text: item.text.trim() }))
        .filter((item) => item.text.length > 0),
    })),
  };

  return landingFinalFormatSchema.parse(normalized);
}

export function createEmptyFinalFormatStage(index: number): FinalFormatStage {
  return finalFormatStageSchema.parse({
    id: `stage-${Date.now()}-${index}`,
    title: `Giai đoạn ${index + 1}`,
    subtitle: "",
    icon: DEFAULT_ICON_BY_INDEX[index % DEFAULT_ICON_BY_INDEX.length],
    accent: DEFAULT_ACCENT_BY_INDEX[index % DEFAULT_ACCENT_BY_INDEX.length],
    items: [{ text: "Nội dung sẽ được cập nhật." }],
  });
}
