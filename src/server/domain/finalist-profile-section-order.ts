import { z } from "zod";

export const FINALIST_PROFILE_SECTION_IDS = [
  "members",
  "project",
  "highlights",
  "video",
  "demo",
] as const;

export type FinalistProfileSectionId = (typeof FINALIST_PROFILE_SECTION_IDS)[number];

export const DEFAULT_FINALIST_PROFILE_SECTION_ORDER: FinalistProfileSectionId[] = [
  "members",
  "project",
  "highlights",
  "video",
  "demo",
];

export const FINALIST_PROFILE_SECTION_LABELS: Record<FinalistProfileSectionId, string> = {
  members: "Thành viên đội thi",
  project: "Thông tin dự án",
  highlights: "Điểm nổi bật",
  video: "Video giới thiệu",
  demo: "Demo",
};

const sectionIdSchema = z.enum(FINALIST_PROFILE_SECTION_IDS);

export function parseFinalistProfileSectionOrder(json: unknown): FinalistProfileSectionId[] | null {
  if (json == null) return null;
  if (!Array.isArray(json)) return null;
  const parsed: FinalistProfileSectionId[] = [];
  const seen = new Set<FinalistProfileSectionId>();
  for (const item of json) {
    const result = sectionIdSchema.safeParse(item);
    if (!result.success || seen.has(result.data)) continue;
    seen.add(result.data);
    parsed.push(result.data);
  }
  if (parsed.length === 0) return null;
  return normalizeFinalistProfileSectionOrder(parsed);
}

export function normalizeFinalistProfileSectionOrder(
  order: FinalistProfileSectionId[],
): FinalistProfileSectionId[] {
  const seen = new Set<FinalistProfileSectionId>();
  const result: FinalistProfileSectionId[] = [];
  for (const id of order) {
    if (!FINALIST_PROFILE_SECTION_IDS.includes(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  for (const id of FINALIST_PROFILE_SECTION_IDS) {
    if (!seen.has(id)) result.push(id);
  }
  return result;
}

export function resolveFinalistProfileSectionOrder(
  stored: unknown,
): FinalistProfileSectionId[] {
  const custom = parseFinalistProfileSectionOrder(stored);
  if (custom) return custom;
  return [...DEFAULT_FINALIST_PROFILE_SECTION_ORDER];
}

export function validateFinalistProfileSectionOrderInput(
  order: unknown,
): FinalistProfileSectionId[] {
  if (!Array.isArray(order)) {
    throw new Error("Thứ tự section không hợp lệ.");
  }
  if (order.length !== FINALIST_PROFILE_SECTION_IDS.length) {
    throw new Error("Danh sách section phải gồm đúng 5 mục, không trùng.");
  }
  const parsed: FinalistProfileSectionId[] = [];
  for (const item of order) {
    const result = sectionIdSchema.safeParse(item);
    if (!result.success) throw new Error("ID section không hợp lệ.");
    parsed.push(result.data);
  }
  if (new Set(parsed).size !== parsed.length) {
    throw new Error("ID section trùng lặp.");
  }
  const missing = FINALIST_PROFILE_SECTION_IDS.filter((id) => !parsed.includes(id));
  if (missing.length > 0) {
    throw new Error("Danh sách section thiếu mục bắt buộc.");
  }
  return parsed;
}
