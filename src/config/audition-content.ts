import { z } from "zod";

export const auditionChallengeSchema = z.object({
  title: z.string().min(1).max(500),
  context: z.string().min(1).max(8000),
  challenge: z.string().min(1).max(8000),
  requirements: z.array(z.string().min(1).max(2000)).min(1).max(30),
  demoRequirements: z.array(z.string().min(1).max(2000)).min(1).max(30),
  optionalIdeas: z.array(z.string().max(2000)).max(30),
});

export type AuditionChallenge = z.infer<typeof auditionChallengeSchema>;

export const auditionFormFieldKeySchema = z.enum([
  "submissionTitle",
  "targetUsers",
  "solutionSummary",
  "expectedImpact",
  "technicalApproach",
  "geminiUsageSummary",
  "promptingProcessSummary",
  "introVideoUrl",
  "deployedDemoUrl",
  "repositoryUrl",
  "geminiConversationShareUrl",
  "originalityDeclaration",
]);

export type AuditionFormFieldKey = z.infer<typeof auditionFormFieldKeySchema>;

export const auditionFormGroupSchema = z.enum(["solution", "gemini", "evidence", "commitment"]);

export type AuditionFormGroup = z.infer<typeof auditionFormGroupSchema>;

export const auditionFormFieldConfigSchema = z.object({
  label: z.string().min(1).max(200),
  helperText: z.string().max(1000),
  placeholder: z.string().max(500),
  visible: z.boolean(),
  required: z.boolean(),
  maxLength: z.number().int().min(1).max(10000),
  order: z.number().int().min(0).max(100),
  group: auditionFormGroupSchema,
});

export type AuditionFormFieldConfig = z.infer<typeof auditionFormFieldConfigSchema>;

export type AuditionFormConfig = Record<AuditionFormFieldKey, AuditionFormFieldConfig>;

export const auditionFormBundleSchema = z.object({
  draft: z.record(auditionFormFieldKeySchema, auditionFormFieldConfigSchema),
  published: z.record(auditionFormFieldKeySchema, auditionFormFieldConfigSchema),
});

export type AuditionFormBundle = z.infer<typeof auditionFormBundleSchema>;

export const auditionContentRevisionSnapshotSchema = z.object({
  challenge: auditionChallengeSchema,
  form: z.record(auditionFormFieldKeySchema, auditionFormFieldConfigSchema),
});

export type AuditionContentRevisionSnapshot = z.infer<
  typeof auditionContentRevisionSnapshotSchema
>;

export const auditionContentSchema = z.object({
  challenge: z.object({
    draft: auditionChallengeSchema,
    published: auditionChallengeSchema,
  }),
  form: auditionFormBundleSchema,
  revision: z.number().int().min(1).optional(),
  history: z.record(z.string(), auditionContentRevisionSnapshotSchema).optional(),
});

export type AuditionContentSettings = z.infer<typeof auditionContentSchema>;

export const AUDITION_FORM_FIELD_KEYS = auditionFormFieldKeySchema.options;

export const AUDITION_FORM_GROUP_LABELS: Record<AuditionFormGroup, string> = {
  solution: "I. Thông tin giải pháp",
  gemini: "II. Ứng dụng Gemini & Prompting",
  evidence: "III. Minh chứng",
  commitment: "IV. Cam kết",
};

export const AUDITION_FORM_GROUP_ORDER: AuditionFormGroup[] = [
  "solution",
  "gemini",
  "evidence",
  "commitment",
];

const URL_FIELD_KEYS = new Set<AuditionFormFieldKey>([
  "introVideoUrl",
  "deployedDemoUrl",
  "repositoryUrl",
  "geminiConversationShareUrl",
]);

const HTTPS_ONLY_URL_FIELD_KEYS = new Set<AuditionFormFieldKey>(["geminiConversationShareUrl"]);

export function isAuditionHttpsOnlyUrlField(key: AuditionFormFieldKey): boolean {
  return HTTPS_ONLY_URL_FIELD_KEYS.has(key);
}

const CHECKBOX_FIELD_KEYS = new Set<AuditionFormFieldKey>(["originalityDeclaration"]);

const TEXT_INPUT_FIELD_KEYS = new Set<AuditionFormFieldKey>(["submissionTitle"]);

export function isAuditionUrlField(key: AuditionFormFieldKey): boolean {
  return URL_FIELD_KEYS.has(key);
}

export function isAuditionCheckboxField(key: AuditionFormFieldKey): boolean {
  return CHECKBOX_FIELD_KEYS.has(key);
}

export function isAuditionTextInputField(key: AuditionFormFieldKey): boolean {
  return TEXT_INPUT_FIELD_KEYS.has(key);
}

export const DEFAULT_AUDITION_CHALLENGE: AuditionChallenge = {
  title: "Việt phục Remix: Phối trang phục truyền thống theo phong cách Gen Z",
  context:
    "Áo dài, áo tứ thân, áo ngũ thân và nhiều loại trang phục truyền thống đang được người trẻ quan tâm trở lại. Tuy nhiên, người dùng chưa dễ dàng tìm hiểu đặc điểm, hoàn cảnh sử dụng và cách phối trang phục vừa hiện đại vừa tôn trọng giá trị văn hóa.",
  challenge:
    "Xây dựng ứng dụng giúp học sinh, sinh viên khám phá và phối trang phục truyền thống Việt Nam theo sự kiện, địa phương hoặc phong cách cá nhân.",
  requirements: [
    "Chọn nhóm trang phục hoặc bối cảnh văn hóa.",
    "Xác định nhu cầu người dùng.",
    "Phác thảo trải nghiệm phối đồ.",
    "Đề xuất cách bảo đảm thông tin văn hóa được thể hiện phù hợp.",
  ],
  demoRequirements: [
    "Chọn loại trang phục hoặc sự kiện.",
    "Chọn màu sắc, phụ kiện hoặc phong cách.",
    "Xem kết quả phối đồ dưới dạng hình ảnh, thẻ gợi ý hoặc mockup.",
    "Đọc thông tin ngắn về nguồn gốc hoặc ý nghĩa của trang phục.",
  ],
  optionalIdeas: [
    "Tải ảnh hoặc chọn nhân vật đại diện để thử phối đồ.",
    "Gợi ý trang phục theo thời tiết và sự kiện.",
    "Kiểm tra sự hài hòa của màu sắc.",
    "So sánh các phương án phối.",
    "Tạo và chia sẻ \"lookbook Việt phục\".",
    "Cảnh báo những cách kết hợp có thể làm sai lệch đặc trưng văn hóa.",
  ],
};

/** Labels/helpers from the pre-config participant form (production before draft/publish). */
export const LEGACY_PUBLISHED_FORM_CONFIG: AuditionFormConfig = {
  submissionTitle: {
    label: "Tiêu đề",
    helperText: "",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 200,
    order: 0,
    group: "solution",
  },
  targetUsers: {
    label: "Người dùng mục tiêu",
    helperText: "",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 2000,
    order: 1,
    group: "solution",
  },
  solutionSummary: {
    label: "Tóm tắt giải pháp",
    helperText: "",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 4000,
    order: 2,
    group: "solution",
  },
  expectedImpact: {
    label: "Tác động kỳ vọng",
    helperText: "",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 3000,
    order: 3,
    group: "solution",
  },
  technicalApproach: {
    label: "Hướng tiếp cận kỹ thuật",
    helperText: "",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 6000,
    order: 4,
    group: "solution",
  },
  geminiUsageSummary: {
    label: "Cách sử dụng Gemini",
    helperText: "",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 5000,
    order: 0,
    group: "gemini",
  },
  promptingProcessSummary: {
    label: "Quy trình prompting",
    helperText: "",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 5000,
    order: 1,
    group: "gemini",
  },
  introVideoUrl: {
    label: "URL video giới thiệu",
    helperText: "",
    placeholder: "https://youtu.be/...",
    visible: true,
    required: true,
    maxLength: 2048,
    order: 0,
    group: "evidence",
  },
  deployedDemoUrl: {
    label: "URL demo",
    helperText: "",
    placeholder: "https://...",
    visible: true,
    required: true,
    maxLength: 2048,
    order: 1,
    group: "evidence",
  },
  repositoryUrl: {
    label: "URL repository",
    helperText: "",
    placeholder: "https://github.com/...",
    visible: true,
    required: true,
    maxLength: 2048,
    order: 2,
    group: "evidence",
  },
  geminiConversationShareUrl: {
    label: "URL chia sẻ cuộc trò chuyện với Gemini",
    helperText:
      "Liên kết chia sẻ cuộc trò chuyện Gemini mà đội đã sử dụng trong quá trình xây dựng giải pháp.",
    placeholder: "https://...",
    visible: true,
    required: true,
    maxLength: 2048,
    order: 3,
    group: "evidence",
  },
  originalityDeclaration: {
    label: "Cam kết bài dự thi là nguyên gốc",
    helperText: "",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 1,
    order: 0,
    group: "commitment",
  },
};

export const DEFAULT_AUDITION_FORM_CONFIG: AuditionFormConfig = {
  submissionTitle: {
    label: "Tên giải pháp",
    helperText: "Đặt tên ngắn gọn, dễ nhận biết cho sản phẩm hoặc giải pháp của đội.",
    placeholder: "Ví dụ: Việt Phục AI Stylist",
    visible: true,
    required: true,
    maxLength: 200,
    order: 0,
    group: "solution",
  },
  targetUsers: {
    label: "Nhu cầu người dùng và tình huống sử dụng",
    helperText:
      "Mô tả nhu cầu hoặc vấn đề cụ thể của người dùng mà giải pháp hướng tới và những tình huống chính họ sẽ sử dụng sản phẩm.",
    placeholder:
      "Ví dụ: Sinh viên muốn mặc Việt phục trong lễ hội nhưng khó lựa chọn trang phục, màu sắc và phụ kiện phù hợp...",
    visible: true,
    required: true,
    maxLength: 2000,
    order: 1,
    group: "solution",
  },
  solutionSummary: {
    label: "Tóm tắt giải pháp",
    helperText:
      "Mô tả ngắn gọn cách giải pháp của đội giải quyết nhu cầu đã xác định và trải nghiệm chính mà sản phẩm mang lại.",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 4000,
    order: 2,
    group: "solution",
  },
  expectedImpact: {
    label: "Tác động kỳ vọng",
    helperText:
      "Mô tả giá trị mà giải pháp có thể mang lại cho người dùng, cộng đồng và việc bảo tồn hoặc phát huy giá trị văn hóa.",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 3000,
    order: 3,
    group: "solution",
  },
  technicalApproach: {
    label: "Hướng tiếp cận và giải pháp kỹ thuật",
    helperText:
      "Mô tả kiến trúc hệ thống, công nghệ sử dụng, dữ liệu, luồng xử lý và các giải pháp kỹ thuật chính.",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 6000,
    order: 4,
    group: "solution",
  },
  geminiUsageSummary: {
    label: "Cách sử dụng Gemini",
    helperText:
      "Mô tả Gemini được tích hợp và sử dụng ở đâu trong giải pháp, những nhiệm vụ Gemini đảm nhận, cùng đầu vào và đầu ra chính.",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 5000,
    order: 0,
    group: "gemini",
  },
  promptingProcessSummary: {
    label: "Chiến lược và quy trình prompting",
    helperText:
      "Mô tả cách đội xây dựng prompt, cung cấp ngữ cảnh, kiểm thử và cải tiến prompt, cũng như cách xử lý kết quả trả về từ Gemini.",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 5000,
    order: 1,
    group: "gemini",
  },
  introVideoUrl: {
    label: "URL video giới thiệu",
    helperText: "Liên kết video giới thiệu sản phẩm và giải pháp của đội.",
    placeholder: "https://youtu.be/...",
    visible: true,
    required: true,
    maxLength: 2048,
    order: 0,
    group: "evidence",
  },
  deployedDemoUrl: {
    label: "URL demo",
    helperText: "Liên kết tới bản demo đang hoạt động của sản phẩm.",
    placeholder: "https://...",
    visible: true,
    required: true,
    maxLength: 2048,
    order: 1,
    group: "evidence",
  },
  repositoryUrl: {
    label: "URL repository",
    helperText: "Liên kết repository chứa mã nguồn của bài dự thi.",
    placeholder: "https://github.com/...",
    visible: true,
    required: true,
    maxLength: 2048,
    order: 2,
    group: "evidence",
  },
  geminiConversationShareUrl: {
    label: "URL chia sẻ cuộc trò chuyện với Gemini",
    helperText:
      "Liên kết chia sẻ cuộc trò chuyện Gemini mà đội đã sử dụng trong quá trình xây dựng giải pháp.",
    placeholder: "https://gemini.google.com/share/...",
    visible: true,
    required: true,
    maxLength: 2048,
    order: 3,
    group: "evidence",
  },
  originalityDeclaration: {
    label: "Cam kết bài dự thi là nguyên gốc",
    helperText: "",
    placeholder: "",
    visible: true,
    required: true,
    maxLength: 1,
    order: 0,
    group: "commitment",
  },
};

export const MAX_AUDITION_FIELD_LENGTH: Record<AuditionFormFieldKey, number> = {
  submissionTitle: 200,
  targetUsers: 2000,
  solutionSummary: 4000,
  expectedImpact: 3000,
  technicalApproach: 6000,
  geminiUsageSummary: 5000,
  promptingProcessSummary: 5000,
  introVideoUrl: 2048,
  deployedDemoUrl: 2048,
  repositoryUrl: 2048,
  geminiConversationShareUrl: 2048,
  originalityDeclaration: 1,
};

function mergeFormConfig(
  base: AuditionFormConfig,
  partial?: Record<string, unknown>,
): AuditionFormConfig {
  const merged = { ...base };
  if (!partial || typeof partial !== "object") return merged;
  for (const key of AUDITION_FORM_FIELD_KEYS) {
    const field = partial[key];
    if (field && typeof field === "object") {
      merged[key] = { ...base[key], ...(field as AuditionFormFieldConfig) };
    }
  }
  return merged;
}

function isLegacyFlatForm(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return AUDITION_FORM_FIELD_KEYS.some((key) => key in record && !("draft" in record) && !("published" in record));
}

export function defaultAuditionContentSettings(
  overrides: Partial<AuditionContentSettings> = {},
): AuditionContentSettings {
  const challenge = DEFAULT_AUDITION_CHALLENGE;
  const form = DEFAULT_AUDITION_FORM_CONFIG;
  return auditionContentSchema.parse({
    challenge: {
      draft: challenge,
      published: challenge,
    },
    form: {
      draft: form,
      published: form,
    },
    revision: 1,
    ...overrides,
  });
}

function parseHistory(value: unknown): Record<string, AuditionContentRevisionSnapshot> | undefined {
  if (!value || typeof value !== "object") return undefined;
  const parsed: Record<string, AuditionContentRevisionSnapshot> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const snapshot = auditionContentRevisionSnapshotSchema.safeParse(entry);
    if (snapshot.success) {
      parsed[key] = snapshot.data;
    }
  }
  return Object.keys(parsed).length > 0 ? parsed : undefined;
}

function freshInstallContentSettings(): AuditionContentSettings {
  const challenge = DEFAULT_AUDITION_CHALLENGE;
  return auditionContentSchema.parse({
    challenge: {
      draft: challenge,
      published: challenge,
    },
    form: {
      draft: DEFAULT_AUDITION_FORM_CONFIG,
      published: LEGACY_PUBLISHED_FORM_CONFIG,
    },
    revision: 1,
  });
}

export function parseAuditionContent(value: unknown): AuditionContentSettings {
  if (!value || typeof value !== "object") return freshInstallContentSettings();
  const record = value as Record<string, unknown>;

  const challengeRecord =
    record.challenge && typeof record.challenge === "object"
      ? (record.challenge as Record<string, unknown>)
      : {};

  const defaults = defaultAuditionContentSettings();
  let formBundle: AuditionFormBundle;
  if (isLegacyFlatForm(record.form)) {
    const legacyPublished = mergeFormConfig(
      LEGACY_PUBLISHED_FORM_CONFIG,
      record.form as Record<string, unknown>,
    );
    formBundle = {
      published: legacyPublished,
      draft: DEFAULT_AUDITION_FORM_CONFIG,
    };
  } else if (record.form && typeof record.form === "object") {
    const formRecord = record.form as Record<string, unknown>;
    formBundle = {
      draft: mergeFormConfig(
        defaults.form.draft,
        formRecord.draft && typeof formRecord.draft === "object"
          ? (formRecord.draft as Record<string, unknown>)
          : undefined,
      ),
      published: mergeFormConfig(
        defaults.form.published,
        formRecord.published && typeof formRecord.published === "object"
          ? (formRecord.published as Record<string, unknown>)
          : formRecord.draft && typeof formRecord.draft === "object"
            ? (formRecord.draft as Record<string, unknown>)
            : undefined,
      ),
    };
  } else {
    formBundle = {
      draft: DEFAULT_AUDITION_FORM_CONFIG,
      published: LEGACY_PUBLISHED_FORM_CONFIG,
    };
  }

  return auditionContentSchema.parse({
    challenge: {
      draft: {
        ...defaults.challenge.draft,
        ...(challengeRecord.draft && typeof challengeRecord.draft === "object"
          ? challengeRecord.draft
          : {}),
      },
      published: {
        ...defaults.challenge.published,
        ...(challengeRecord.published && typeof challengeRecord.published === "object"
          ? challengeRecord.published
          : challengeRecord.draft && typeof challengeRecord.draft === "object"
            ? challengeRecord.draft
            : {}),
      },
    },
    form: formBundle,
    revision: typeof record.revision === "number" ? record.revision : defaults.revision,
    history: parseHistory(record.history),
  });
}

export function getPublishedAuditionChallenge(content: AuditionContentSettings): AuditionChallenge {
  return content.challenge.published;
}

export function getPublishedAuditionFormConfig(content: AuditionContentSettings): AuditionFormConfig {
  return content.form.published;
}

export function getDraftAuditionFormConfig(content: AuditionContentSettings): AuditionFormConfig {
  return content.form.draft;
}

export function getCurrentAuditionContentRevision(content: AuditionContentSettings): number {
  return content.revision ?? 1;
}

export function buildAuditionContentRevisionSnapshot(
  content: AuditionContentSettings,
): AuditionContentRevisionSnapshot {
  return {
    challenge: content.challenge.published,
    form: content.form.published,
  };
}

export function resolveAuditionContentSnapshot(
  content: AuditionContentSettings,
  revision?: number | null,
): AuditionContentRevisionSnapshot {
  const currentRevision = getCurrentAuditionContentRevision(content);
  if (!revision || revision === currentRevision) {
    return {
      challenge: content.challenge.published,
      form: content.form.published,
    };
  }
  const snapshot = content.history?.[String(revision)];
  if (snapshot) return snapshot;
  return {
    challenge: content.challenge.published,
    form: content.form.published,
  };
}

export function sortFormFieldsByGroup(
  formConfig: AuditionFormConfig,
  group: AuditionFormGroup,
): Array<{ key: AuditionFormFieldKey; config: AuditionFormFieldConfig }> {
  return AUDITION_FORM_FIELD_KEYS
    .filter((key) => formConfig[key].group === group && formConfig[key].visible)
    .map((key) => ({ key, config: formConfig[key] }))
    .sort((a, b) => a.config.order - b.config.order);
}

export function clampFormFieldMaxLength(
  key: AuditionFormFieldKey,
  maxLength: number,
): number {
  const ceiling = MAX_AUDITION_FIELD_LENGTH[key];
  return Math.min(Math.max(1, maxLength), ceiling);
}
