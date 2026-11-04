"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { fromZonedTime } from "date-fns-tz";
import { requirePermission } from "@/lib/auth/guards";
import { APP_TIMEZONE } from "@/lib/dates";
import {
  parseContentStatus,
  saveAnnouncement,
  saveFaq,
  saveStaticPage,
  deleteTimelineItem,
  saveTimelineItem,
} from "@/server/services/admin-content-service";
import {
  AUDITION_FORM_FIELD_KEYS,
  auditionChallengeSchema,
  auditionFormFieldConfigSchema,
  auditionFormGroupSchema,
  clampFormFieldMaxLength,
  buildAuditionContentRevisionSnapshot,
  getCurrentAuditionContentRevision,
  parseAuditionContent,
  type AuditionChallenge,
  type AuditionFormConfig,
} from "@/config/audition-content";
import {
  normalizeLandingFinalFormat,
  parseLandingFinalFormat,
} from "@/config/landing-final-format";
import {
  normalizeLandingPrizeContent,
  parseLandingPrizeContent,
} from "@/config/landing-prizes";
import { countDraftsExceedingFormLimits } from "@/server/domain/audition-form-limits";
import {
  getProductionCompetition,
  updateCompetitionSettings,
} from "@/server/services/competition-service";

export type ContentActionState = { ok: boolean; message: string };

function fail(error: unknown): ContentActionState {
  return { ok: false, message: error instanceof Error ? error.message : "Không lưu được." };
}

function requiredText(formData: FormData, name: string, label: string) {
  const value = String(formData.get(name) ?? "").trim();
  if (!value) throw new Error(`Cần ${label}.`);
  return value;
}

function optionalDate(formData: FormData, name: string, label: string) {
  const raw = String(formData.get(name) ?? "").trim();
  if (!raw) return null;
  const value = fromZonedTime(raw, APP_TIMEZONE);
  if (Number.isNaN(value.getTime())) throw new Error(`${label} không hợp lệ.`);
  return value;
}

function revalidateSite(slug?: string) {
  revalidatePath("/");
  revalidatePath("/finalists");
  revalidatePath("/faq");
  revalidatePath("/lich-trinh");
  revalidatePath("/tin-tuc");
  revalidatePath("/admin/content");
  revalidatePath("/admin/faqs");
  revalidatePath("/admin/announcements");
  revalidatePath("/dashboard/audition");
  if (slug) {
    revalidatePath(`/${slug}`);
    revalidatePath(`/tin-tuc/${slug}`);
  }
}

function parseStringList(formData: FormData, prefix: string): string[] {
  const items: string[] = [];
  for (let index = 0; index < 30; index += 1) {
    const value = String(formData.get(`${prefix}${index}`) ?? "").trim();
    if (value) items.push(value);
  }
  return items;
}

function parseChallengeDraft(formData: FormData): AuditionChallenge {
  const requirements = parseStringList(formData, "challengeRequirement");
  const demoRequirements = parseStringList(formData, "challengeDemoRequirement");
  const optionalIdeas = parseStringList(formData, "challengeOptionalIdea");
  if (requirements.length === 0) throw new Error("Cần ít nhất một yêu cầu.");
  if (demoRequirements.length === 0) {
    throw new Error("Cần ít nhất một mục trong bản demo cần cho phép người dùng.");
  }
  return auditionChallengeSchema.parse({
    title: requiredText(formData, "challengeTitle", "tên đề"),
    context: requiredText(formData, "challengeContext", "bối cảnh"),
    challenge: requiredText(formData, "challengeText", "thử thách"),
    requirements,
    demoRequirements,
    optionalIdeas,
  });
}

function parseAuditionFormConfigFromFormData(formData: FormData): AuditionFormConfig {
  const form: Partial<AuditionFormConfig> = {};
  for (const key of AUDITION_FORM_FIELD_KEYS) {
    const label = requiredText(formData, `field_${key}_label`, `label của ${key}`);
    const helperText = String(formData.get(`field_${key}_helperText`) ?? "");
    const placeholder = String(formData.get(`field_${key}_placeholder`) ?? "");
    const visible = formData.get(`field_${key}_visible`) === "on";
    const required = formData.get(`field_${key}_required`) === "on";
    const maxLength = clampFormFieldMaxLength(
      key,
      Number(formData.get(`field_${key}_maxLength`) ?? 1) || 1,
    );
    const order = Number(formData.get(`field_${key}_order`) ?? 0) || 0;
    const group = auditionFormGroupSchema.parse(String(formData.get(`field_${key}_group`) ?? "solution"));
    form[key] = auditionFormFieldConfigSchema.parse({
      label,
      helperText,
      placeholder,
      visible,
      required: visible ? required : false,
      maxLength,
      order,
      group,
    });
  }
  return form as AuditionFormConfig;
}

export async function saveAuditionContentAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  try {
    const competition = await getProductionCompetition();
    if (!competition) throw new Error("Chưa có cuộc thi production.");

    const current = parseAuditionContent(competition.settings.auditionContent);
    const draft = parseChallengeDraft(formData);
    const form = parseAuditionFormConfigFromFormData(formData);

    const exceededDrafts = await countDraftsExceedingFormLimits(competition.id, form);

    await updateCompetitionSettings({
      competitionId: competition.id,
      actorUserId: user.id,
      settings: {
        ...competition.settings,
        auditionContent: {
          ...current,
          challenge: {
            ...current.challenge,
            draft,
          },
          form: {
            ...current.form,
            draft: form,
          },
        },
      },
      reason: String(formData.get("reason") ?? "").trim() || "Cập nhật đề thi và form Audition",
    });
    revalidateSite();
    revalidatePath("/admin/settings");
    revalidatePath("/reviewer");
    let message = "Đã lưu bản nháp (đề thi và form nộp bài). Thí sinh chưa thấy thay đổi cho đến khi công bố.";
    if (exceededDrafts > 0) {
      message += ` Cảnh báo: Có ${exceededDrafts} bản nháp hiện vượt giới hạn mới. Nếu áp dụng thay đổi này, các đội này sẽ cần rút ngắn nội dung trước khi nộp.`;
    }
    return { ok: true, message };
  } catch (error) {
    return fail(error);
  }
}

export async function publishAuditionChallengeAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  try {
    const competition = await getProductionCompetition();
    if (!competition) throw new Error("Chưa có cuộc thi production.");

    const current = parseAuditionContent(competition.settings.auditionContent);
    const publishedChallenge = current.challenge.draft;
    const publishedForm = current.form.draft;
    const currentRevision = getCurrentAuditionContentRevision(current);
    const nextRevision = currentRevision + 1;
    const history = { ...(current.history ?? {}) };
    history[String(currentRevision)] = buildAuditionContentRevisionSnapshot(current);

    const exceededDrafts = await countDraftsExceedingFormLimits(competition.id, publishedForm);
    if (exceededDrafts > 0) {
      return {
        ok: false,
        message: `Không thể công bố: có ${exceededDrafts} bản nháp vượt giới hạn ký tự mới. Các đội cần rút ngắn nội dung trước khi công bố cấu hình này.`,
      };
    }

    await updateCompetitionSettings({
      competitionId: competition.id,
      actorUserId: user.id,
      settings: {
        ...competition.settings,
        auditionContent: {
          ...current,
          challenge: {
            ...current.challenge,
            published: publishedChallenge,
          },
          form: {
            ...current.form,
            published: publishedForm,
          },
          revision: nextRevision,
          history,
        },
      },
      reason: String(formData.get("reason") ?? "").trim() || "Công bố đề thi và form Audition",
    });
    revalidateSite();
    revalidatePath("/reviewer");
    return {
      ok: true,
      message: `Đã công bố đề thi và form nộp bài (revision ${nextRevision}) cho thí sinh.`,
    };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteTimelineItemAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  try {
    const id = String(formData.get("id") ?? "").trim();
    if (!id) throw new Error("Thiếu mốc lịch trình.");
    const reason = String(formData.get("reason") ?? "").trim() || "Xóa mốc lịch trình";
    await deleteTimelineItem({ actorUserId: user.id, id, reason });
    revalidateSite();
    return { ok: true, message: "Đã xóa mốc lịch trình." };
  } catch (error) {
    return fail(error);
  }
}

export async function saveTimelineItemAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  try {
    const id = String(formData.get("id") ?? "").trim() || undefined;
    await saveTimelineItem({
      actorUserId: user.id,
      id,
      title: String(formData.get("title") ?? ""),
      description: String(formData.get("description") ?? ""),
      startAt: optionalDate(formData, "startAt", "Thời điểm bắt đầu"),
      endAt: optionalDate(formData, "endAt", "Thời điểm kết thúc"),
      statusLabel: String(formData.get("statusLabel") ?? ""),
      displayOrder: Number(formData.get("displayOrder") ?? 0) || 0,
      status: parseContentStatus(String(formData.get("status") ?? "DRAFT")),
    });
    revalidateSite();
    return {
      ok: true,
      message: id
        ? "Đã lưu mốc lịch trình. Chỉ mục Đã đăng mới hiện trên website."
        : "Đã tạo mốc lịch trình. Chỉ mục Đã đăng mới hiện trên website.",
    };
  } catch (error) {
    return fail(error);
  }
}

export async function saveLandingFinalFormatAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  try {
    const competition = await getProductionCompetition();
    if (!competition) throw new Error("Chưa có cuộc thi production.");

    const raw = String(formData.get("finalFormatJson") ?? "").trim();
    if (!raw) throw new Error("Không có dữ liệu thể thức vòng chung kết.");

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("Dữ liệu thể thức vòng chung kết không hợp lệ.");
    }

    const content = normalizeLandingFinalFormat(parseLandingFinalFormat(parsed));

    await updateCompetitionSettings({
      competitionId: competition.id,
      actorUserId: user.id,
      settings: {
        ...competition.settings,
        landingFinalFormat: content,
        landingFinalRoundTitle: content.title,
      },
      reason:
        String(formData.get("reason") ?? "").trim() || "Cập nhật thể thức vòng chung kết trang chủ",
    });
    revalidateSite();
    revalidatePath("/admin/settings");
    return { ok: true, message: "Đã lưu thể thức vòng chung kết trên trang chủ." };
  } catch (error) {
    return fail(error);
  }
}

function parseLandingResourceLinks(formData: FormData) {
  const links = [];
  for (let index = 0; index < 12; index += 1) {
    const label = String(formData.get(`linkLabel${index}`) ?? "").trim();
    const url = String(formData.get(`linkUrl${index}`) ?? "").trim();
    const icon = String(formData.get(`linkIcon${index}`) ?? "").trim() || "🔗";
    if (!label && !url) continue;
    if (!label || !url) {
      throw new Error(`Liên kết số ${index + 1} cần cả tên hiển thị và URL.`);
    }
    links.push({ label, url, icon });
  }
  if (links.length === 0) throw new Error("Cần ít nhất một liên kết tài nguyên.");
  return links;
}

export async function saveLandingResourcesAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  try {
    const competition = await getProductionCompetition();
    if (!competition) throw new Error("Chưa có cuộc thi production.");

    await updateCompetitionSettings({
      competitionId: competition.id,
      actorUserId: user.id,
      settings: {
        ...competition.settings,
        landingResourcesTitle: requiredText(formData, "landingResourcesTitle", "tiêu đề phần tài nguyên"),
        landingResourcesFeaturedBadge: requiredText(formData, "landingResourcesFeaturedBadge", "nhãn thẻ VibeCoding"),
        landingResourcesFeaturedTitle: requiredText(formData, "landingResourcesFeaturedTitle", "tiêu đề thẻ VibeCoding"),
        landingResourcesFeaturedDescription: requiredText(
          formData,
          "landingResourcesFeaturedDescription",
          "mô tả thẻ VibeCoding",
        ),
        landingResourcesHandbookUrl: requiredText(formData, "landingResourcesHandbookUrl", "liên kết cẩm nang"),
        landingResourcesGuideUrl: requiredText(formData, "landingResourcesGuideUrl", "liên kết hướng dẫn"),
        landingResourcesGridTitle: requiredText(formData, "landingResourcesGridTitle", "tiêu đề danh sách tài liệu"),
        landingResourcesGridDescription: requiredText(
          formData,
          "landingResourcesGridDescription",
          "mô tả danh sách tài liệu",
        ),
        landingResourceLinks: parseLandingResourceLinks(formData),
      },
      reason: String(formData.get("reason") ?? "").trim() || "Cập nhật phần tài nguyên trang chủ",
    });
    revalidateSite();
    revalidatePath("/admin/settings");
    return { ok: true, message: "Đã lưu phần Tài nguyên khác trên trang chủ." };
  } catch (error) {
    return fail(error);
  }
}

export async function saveLandingPrizeContentAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  try {
    const competition = await getProductionCompetition();
    if (!competition) throw new Error("Chưa có cuộc thi production.");

    const raw = String(formData.get("prizeContentJson") ?? "").trim();
    if (!raw) throw new Error("Không có dữ liệu cơ cấu giải thưởng.");

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error("Dữ liệu cơ cấu giải thưởng không hợp lệ.");
    }

    const content = normalizeLandingPrizeContent(parseLandingPrizeContent(parsed));
    const { participantSection: _participantSection, ...prizeContent } = content;

    await updateCompetitionSettings({
      competitionId: competition.id,
      actorUserId: user.id,
      settings: {
        ...competition.settings,
        landingPrizeContent: prizeContent,
      },
      reason: String(formData.get("reason") ?? "").trim() || "Cập nhật cơ cấu giải thưởng trang chủ",
    });
    revalidateSite();
    revalidatePath("/admin/settings");
    return { ok: true, message: "Đã lưu cơ cấu giải thưởng trên trang chủ." };
  } catch (error) {
    return fail(error);
  }
}

export async function saveLandingOverviewAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  try {
    const competition = await getProductionCompetition();
    if (!competition) throw new Error("Chưa có cuộc thi production.");

    await updateCompetitionSettings({
      competitionId: competition.id,
      actorUserId: user.id,
      settings: {
        ...competition.settings,
        fullDescription: requiredText(formData, "fullDescription", "nội dung giới thiệu trang chủ"),
      },
      reason: String(formData.get("reason") ?? "").trim() || "Cập nhật phần giới thiệu trang chủ",
    });
    revalidateSite();
    revalidatePath("/admin/settings");
    return { ok: true, message: "Đã cập nhật nội dung giới thiệu trên trang chủ." };
  } catch (error) {
    return fail(error);
  }
}

export async function saveStaticPageAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  let redirectTo: string | null = null;
  try {
    const id = String(formData.get("id") ?? "").trim() || undefined;
    const page = await saveStaticPage({
      actorUserId: user.id,
      id,
      slug: String(formData.get("slug") ?? ""),
      title: String(formData.get("title") ?? ""),
      bodyMarkdown: String(formData.get("bodyMarkdown") ?? ""),
      status: parseContentStatus(String(formData.get("status") ?? "DRAFT")),
    });
    revalidateSite(page.slug);
    if (!id) redirectTo = `/admin/content/${page.id}`;
    else return { ok: true, message: `Đã lưu. Trang công khai: /${page.slug} (chỉ hiện khi Đã đăng).` };
  } catch (error) {
    return fail(error);
  }
  if (redirectTo) redirect(redirectTo);
  return { ok: true, message: "Đã lưu." };
}

export async function saveFaqAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  let redirectTo: string | null = null;
  try {
    const id = String(formData.get("id") ?? "").trim() || undefined;
    const faq = await saveFaq({
      actorUserId: user.id,
      id,
      question: String(formData.get("question") ?? ""),
      answerMarkdown: String(formData.get("answerMarkdown") ?? ""),
      displayOrder: Number(formData.get("displayOrder") ?? 0) || 0,
      status: parseContentStatus(String(formData.get("status") ?? "DRAFT")),
    });
    revalidateSite();
    if (!id) redirectTo = `/admin/faqs/${faq.id}`;
    else return { ok: true, message: "Đã lưu FAQ. Chỉ mục Đã đăng mới hiện trên /faq và trang chủ." };
  } catch (error) {
    return fail(error);
  }
  if (redirectTo) redirect(redirectTo);
  return { ok: true, message: "Đã lưu." };
}

export async function saveAnnouncementAction(
  _prev: ContentActionState,
  formData: FormData,
): Promise<ContentActionState> {
  const user = await requirePermission("content:manage");
  const publishRaw = String(formData.get("publishAt") ?? "").trim();
  const publishAt = publishRaw ? new Date(publishRaw) : null;
  if (publishRaw && Number.isNaN(publishAt?.getTime())) {
    return { ok: false, message: "Thời điểm đăng không hợp lệ." };
  }
  let redirectTo: string | null = null;
  try {
    const id = String(formData.get("id") ?? "").trim() || undefined;
    const item = await saveAnnouncement({
      actorUserId: user.id,
      id,
      title: String(formData.get("title") ?? ""),
      slug: String(formData.get("slug") ?? ""),
      excerpt: String(formData.get("excerpt") ?? ""),
      bodyMarkdown: String(formData.get("bodyMarkdown") ?? ""),
      status: parseContentStatus(String(formData.get("status") ?? "DRAFT")),
      publishAt,
    });
    revalidateSite(item.slug);
    if (!id) redirectTo = `/admin/announcements/${item.id}`;
    else return { ok: true, message: `Đã lưu. Tin công khai: /tin-tuc/${item.slug} (chỉ hiện khi Đã đăng).` };
  } catch (error) {
    return fail(error);
  }
  if (redirectTo) redirect(redirectTo);
  return { ok: true, message: "Đã lưu." };
}
