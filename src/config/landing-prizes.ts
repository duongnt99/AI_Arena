import { z } from "zod";

export const LANDING_PRIZE_LIMITS = {
  SECTION_TITLE: 200,
  SECTION_BADGE: 100,
  AWARD_TITLE: 200,
  BENEFIT_TEXT: 1000,
  GIFT_LABEL: 100,
  MAX_AWARDS: 10,
  MAX_BENEFITS_PER_AWARD: 20,
  MAX_CHILDREN_PER_BENEFIT: 10,
  MAX_GIFT_ITEMS: 12,
  MAX_FINALIST_BENEFITS: 10,
  MAX_PARTICIPANT_BENEFITS: 10,
} as const;

export const prizeBenefitChildSchema = z.object({
  text: z.string().min(1).max(LANDING_PRIZE_LIMITS.BENEFIT_TEXT),
});

export type PrizeBenefitChild = z.infer<typeof prizeBenefitChildSchema>;

export const prizeBenefitItemSchema = z.object({
  text: z.string().min(1).max(LANDING_PRIZE_LIMITS.BENEFIT_TEXT),
  children: z.array(prizeBenefitChildSchema).max(LANDING_PRIZE_LIMITS.MAX_CHILDREN_PER_BENEFIT).optional(),
});

export type PrizeBenefitItem = z.infer<typeof prizeBenefitItemSchema>;

export const prizeAwardVariantSchema = z.enum(["champion", "second", "third", "innovation", "generic"]);

export type PrizeAwardVariant = z.infer<typeof prizeAwardVariantSchema>;

export const prizeAwardSchema = z.object({
  key: z.string().min(1).max(50),
  title: z.string().min(1).max(LANDING_PRIZE_LIMITS.AWARD_TITLE),
  variant: prizeAwardVariantSchema,
  benefits: z.array(prizeBenefitItemSchema).min(1).max(LANDING_PRIZE_LIMITS.MAX_BENEFITS_PER_AWARD),
});

export type PrizeAward = z.infer<typeof prizeAwardSchema>;

export const prizeGiftItemSchema = z.object({
  label: z.string().min(1).max(LANDING_PRIZE_LIMITS.GIFT_LABEL),
});

export type PrizeGiftItem = z.infer<typeof prizeGiftItemSchema>;

export const landingPrizeContentSchema = z.object({
  sectionTitle: z.string().min(1).max(LANDING_PRIZE_LIMITS.SECTION_TITLE),
  sectionBadge: z.string().min(1).max(LANDING_PRIZE_LIMITS.SECTION_BADGE),
  awards: z.array(prizeAwardSchema).min(1).max(LANDING_PRIZE_LIMITS.MAX_AWARDS),
  finalistSection: z.object({
    title: z.string().min(1).max(LANDING_PRIZE_LIMITS.AWARD_TITLE),
    giftSetTitle: z.string().min(1).max(LANDING_PRIZE_LIMITS.AWARD_TITLE),
    giftItems: z.array(prizeGiftItemSchema).max(LANDING_PRIZE_LIMITS.MAX_GIFT_ITEMS),
    benefits: z.array(prizeBenefitItemSchema).max(LANDING_PRIZE_LIMITS.MAX_FINALIST_BENEFITS),
  }),
  participantSection: z
    .object({
      title: z.string().min(1).max(LANDING_PRIZE_LIMITS.AWARD_TITLE),
      benefits: z.array(prizeBenefitItemSchema).min(1).max(LANDING_PRIZE_LIMITS.MAX_PARTICIPANT_BENEFITS),
    })
    .optional(),
});

export type LandingPrizeContent = z.infer<typeof landingPrizeContentSchema>;

export const PRIZE_AWARD_VARIANT_ORDER: PrizeAwardVariant[] = [
  "champion",
  "second",
  "third",
  "innovation",
  "generic",
];

export const DEFAULT_LANDING_PRIZE_CONTENT: LandingPrizeContent = {
  sectionTitle: "Cơ cấu giải thưởng",
  sectionBadge: "AI Arena — Champion Spotlight",
  awards: [
    {
      key: "first",
      title: "Giải nhất",
      variant: "champion",
      benefits: [
        {
          text: "Danh hiệu Prompt Master/AI Arena Champion theo quyết định chính thức của BTC.",
        },
        {
          text: "Giấy chứng nhận của Ban tổ chức cuộc thi.",
        },
        {
          text: "Tài khoản Gemini Ultra trong một năm cho mỗi thành viên trong đội thi.",
        },
        {
          text: "Được tập huấn bởi chuyên gia của Google.",
          children: [
            {
              text:
                "Giới thiệu về công nghệ của Google (tùy vào sở thích/nhu cầu của đội chiến thắng).",
            },
            {
              text:
                "Hỗ trợ phát triển sản phẩm: phản hồi chuyên sâu, lộ trình mở rộng quy mô sản phẩm và hướng tiếp thị phù hợp cho dự án của bạn.",
            },
          ],
        },
        {
          text:
            "Tham quan trụ sở Google và các đối tác của ĐHQGHN* tại Singapore trong 3 ngày 2 đêm.",
          children: [
            {
              text: "ĐH Quốc gia Singapore - NUS, ĐH Công nghệ Nanyang - NTU - TBC.",
            },
          ],
        },
      ],
    },
    {
      key: "second",
      title: "Giải nhì",
      variant: "second",
      benefits: [
        {
          text: "Tài khoản Gemini Ultra trong một năm cho mỗi thành viên trong đội thi.",
        },
        {
          text: "Giấy chứng nhận của Ban tổ chức cuộc thi.",
        },
      ],
    },
    {
      key: "third",
      title: "Giải ba",
      variant: "third",
      benefits: [
        {
          text: "Tài khoản Gemini Pro trong một năm cho mỗi thành viên trong đội thi.",
        },
        {
          text: "Giấy chứng nhận của Ban tổ chức cuộc thi.",
        },
      ],
    },
    {
      key: "innovation",
      title: "Giải giải pháp ấn tượng",
      variant: "innovation",
      benefits: [
        {
          text: "Tài khoản Gemini Pro trong nửa năm cho mỗi thành viên trong đội thi.",
        },
        {
          text: "(Thêm 1 năm so với Chính sách hỗ trợ sinh viên hiện nay của Google)",
        },
      ],
    },
  ],
  finalistSection: {
    title: "8 đội vào vòng Chung kết",
    giftSetTitle: "Bộ quà tặng của Google, gồm:",
    giftItems: [
      { label: "Áo polo" },
      { label: "Balo" },
      { label: "Cốc giữ nhiệt" },
      { label: "Túi đựng laptop" },
    ],
    benefits: [
      {
        text: "Được tập huấn bởi các mentor của Google Lab.",
      },
      {
        text:
          "Và các quà tặng, giải thưởng của các nhà tài trợ khác (nếu có và sẽ được công bố dần theo tiến trình tổ chức).",
      },
    ],
  },
};

function mergeAward(partial: Partial<PrizeAward>, fallback: PrizeAward): PrizeAward {
  return prizeAwardSchema.parse({
    ...fallback,
    ...partial,
    benefits:
      partial.benefits && partial.benefits.length > 0 ? partial.benefits : fallback.benefits,
  });
}

export function parseLandingPrizeContent(value: unknown): LandingPrizeContent {
  if (!value || typeof value !== "object") {
    return landingPrizeContentSchema.parse(DEFAULT_LANDING_PRIZE_CONTENT);
  }

  const record = value as Record<string, unknown>;
  const defaults = DEFAULT_LANDING_PRIZE_CONTENT;
  const defaultAwardsByKey = new Map(defaults.awards.map((award) => [award.key, award]));

  let awards: PrizeAward[] = defaults.awards;
  if (Array.isArray(record.awards) && record.awards.length > 0) {
    const parsedAwards = record.awards.map((item, index) => {
      const partial = (item ?? {}) as Partial<PrizeAward>;
      const fallback =
        (partial.key ? defaultAwardsByKey.get(partial.key) : undefined) ??
        defaults.awards[index] ??
        defaults.awards[0];
      return mergeAward(partial, fallback);
    });
    const parsedKeys = new Set(parsedAwards.map((award) => award.key));
    const missingDefaults = defaults.awards.filter((award) => !parsedKeys.has(award.key));
    awards = sortAwardsForDisplay([...parsedAwards, ...missingDefaults]);
  }

  const finalistRecord =
    record.finalistSection && typeof record.finalistSection === "object"
      ? (record.finalistSection as Record<string, unknown>)
      : {};

  const participantRecord =
    record.participantSection && typeof record.participantSection === "object"
      ? (record.participantSection as Record<string, unknown>)
      : {};

  return landingPrizeContentSchema.parse({
    sectionTitle:
      typeof record.sectionTitle === "string" && record.sectionTitle.trim()
        ? record.sectionTitle
        : defaults.sectionTitle,
    sectionBadge:
      typeof record.sectionBadge === "string" && record.sectionBadge.trim()
        ? record.sectionBadge
        : defaults.sectionBadge,
    awards,
    finalistSection: {
      ...defaults.finalistSection,
      ...finalistRecord,
      giftItems:
        Array.isArray(finalistRecord.giftItems) && finalistRecord.giftItems.length > 0
          ? finalistRecord.giftItems
          : defaults.finalistSection.giftItems,
      benefits:
        Array.isArray(finalistRecord.benefits) && finalistRecord.benefits.length > 0
          ? finalistRecord.benefits
          : defaults.finalistSection.benefits,
    },
    participantSection:
      participantRecord && Object.keys(participantRecord).length > 0
        ? {
            title:
              typeof participantRecord.title === "string" && participantRecord.title.trim()
                ? participantRecord.title
                : "Các đội đăng ký tham dự cuộc thi",
            benefits:
              Array.isArray(participantRecord.benefits) && participantRecord.benefits.length > 0
                ? participantRecord.benefits
                : [],
          }
        : undefined,
  });
}

export function sortAwardsForDisplay(awards: PrizeAward[]): PrizeAward[] {
  return [...awards].sort((left, right) => {
    const leftIndex = PRIZE_AWARD_VARIANT_ORDER.indexOf(left.variant);
    const rightIndex = PRIZE_AWARD_VARIANT_ORDER.indexOf(right.variant);
    return (leftIndex === -1 ? 99 : leftIndex) - (rightIndex === -1 ? 99 : rightIndex);
  });
}

function normalizeBenefit(item: PrizeBenefitItem): PrizeBenefitItem {
  const children = (item.children ?? [])
    .map((child) => ({ text: child.text.trim() }))
    .filter((child) => child.text.length > 0);
  return {
    text: item.text.trim(),
    ...(children.length > 0 ? { children } : {}),
  };
}

export function normalizeLandingPrizeContent(value: LandingPrizeContent): LandingPrizeContent {
  const normalized = {
    ...value,
    sectionTitle: value.sectionTitle.trim(),
    sectionBadge: value.sectionBadge.trim(),
    awards: value.awards.map((award) => ({
      ...award,
      title: award.title.trim(),
      benefits: award.benefits.map(normalizeBenefit).filter((benefit) => benefit.text.length > 0),
    })),
    finalistSection: {
      ...value.finalistSection,
      title: value.finalistSection.title.trim(),
      giftSetTitle: value.finalistSection.giftSetTitle.trim(),
      giftItems: value.finalistSection.giftItems
        .map((item) => ({ label: item.label.trim() }))
        .filter((item) => item.label.length > 0),
      benefits: value.finalistSection.benefits
        .map(normalizeBenefit)
        .filter((benefit) => benefit.text.length > 0),
    },
    ...(value.participantSection
      ? {
          participantSection: {
            ...value.participantSection,
            title: value.participantSection.title.trim(),
            benefits: value.participantSection.benefits
              .map(normalizeBenefit)
              .filter((benefit) => benefit.text.length > 0),
          },
        }
      : {}),
  };

  const parsed = landingPrizeContentSchema.parse(normalized);
  if (parsed.participantSection && parsed.participantSection.benefits.length === 0) {
    const { participantSection: _removed, ...withoutParticipant } = parsed;
    return withoutParticipant;
  }
  return parsed;
}
