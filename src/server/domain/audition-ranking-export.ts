import type { AuditionRankingTeamMemberSnapshot } from "@/server/domain/audition-ranking-team-snapshot";
import { PROFILE_VALUE_MISSING_LABEL } from "@/server/domain/participant-profile";
import { excelSafeExportText } from "@/server/domain/reviewer-scores-excel";

export const AUDITION_RANKING_EXPORT_HEADERS = [
  "Thứ hạng",
  "Mã đội",
  "Tên đội",
  "Trường/đơn vị",
  "Tỉnh/thành (trường)",
  "Điểm tổng",
  "Nguồn điểm",
  "Tên các thành viên",
  "Email",
  "Link video giới thiệu",
  "Link demo",
  "Gemini Conversation",
  "Trạng thái rà soát",
  "Trạng thái lựa chọn Chung kết",
] as const;

export const AUDITION_RANKING_EXPORT_COLUMN_COUNT = AUDITION_RANKING_EXPORT_HEADERS.length;

export type AuditionRankingExportLinks = {
  introVideoUrl: string;
  demoUrl: string;
  geminiConversationUrl: string;
};

export function formatRankingExportMemberNames(members: AuditionRankingTeamMemberSnapshot[]): string {
  if (members.length === 0) return PROFILE_VALUE_MISSING_LABEL;
  return members
    .map((member) => {
      const name = member.name?.trim();
      return name ? excelSafeExportText(name) : PROFILE_VALUE_MISSING_LABEL;
    })
    .join("\n");
}

export function formatRankingExportMemberEmails(members: AuditionRankingTeamMemberSnapshot[]): string {
  if (members.length === 0) return PROFILE_VALUE_MISSING_LABEL;
  return members
    .map((member) => {
      const email = member.email?.trim();
      return email ? excelSafeExportText(email) : PROFILE_VALUE_MISSING_LABEL;
    })
    .join("\n");
}

export function submissionVersionLinksForRankingExport(
  version: {
    introVideoUrl?: string | null;
    deployedDemoUrl?: string | null;
    geminiConversationShareUrl?: string | null;
  } | null,
): AuditionRankingExportLinks {
  return {
    introVideoUrl: displayExportUrl(version?.introVideoUrl),
    demoUrl: displayExportUrl(version?.deployedDemoUrl),
    geminiConversationUrl: displayExportUrl(version?.geminiConversationShareUrl),
  };
}

export function displayExportUrl(raw: string | null | undefined): string {
  const trimmed = raw?.trim();
  return trimmed ? excelSafeExportText(trimmed) : PROFILE_VALUE_MISSING_LABEL;
}

export function isExportableHttpUrl(value: string): boolean {
  if (!value || value === PROFILE_VALUE_MISSING_LABEL) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function rankingExportMemberLineCount(members: AuditionRankingTeamMemberSnapshot[]): number {
  return Math.max(1, members.length);
}
