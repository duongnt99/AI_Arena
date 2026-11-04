import { z } from "zod";
import { publicFinalistMemberOverlaySchema } from "@/server/domain/finalist-roster";

const HTTPS_URL = z
  .string()
  .trim()
  .url()
  .refine((value) => value.startsWith("https://"), "Chỉ chấp nhận URL HTTPS.");

export const finalistPublicProfileInputSchema = z.object({
  projectTitle: z.string().max(200),
  projectDescription: z.string().max(8000),
  highlightsMarkdown: z.string().max(8000),
  videoUrl: z.union([z.literal(""), HTTPS_URL]).optional(),
  demoUrl: z.union([z.literal(""), HTTPS_URL]).optional(),
  members: z.array(publicFinalistMemberOverlaySchema).max(12),
  showProjectTitle: z.boolean(),
  showDescription: z.boolean(),
  showHighlights: z.boolean(),
  showVideo: z.boolean(),
  showDemo: z.boolean(),
  showMembers: z.boolean(),
  teamImageAssetId: z.string().cuid().nullable().optional(),
});

export function normalizeOptionalHttpsUrl(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return null;
  const parsed = HTTPS_URL.safeParse(trimmed);
  if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "URL không hợp lệ.");
  return parsed.data;
}

export type VideoProvider = "youtube" | "vimeo" | "google-drive";

export type VideoEmbed = { provider: VideoProvider; embedUrl: string; watchUrl: string };

const GOOGLE_DRIVE_FILE_ID = /^[\w-]{10,}$/;

/** Allowed iframe origins for finalist product videos (defense in depth). */
export const FINALIST_VIDEO_EMBED_ORIGINS = new Set([
  "https://www.youtube.com",
  "https://www.youtube-nocookie.com",
  "https://player.vimeo.com",
  "https://drive.google.com",
]);

export function extractGoogleDriveFileId(parsed: URL): string | null {
  const host = parsed.hostname.replace(/^www\./, "");
  if (host !== "drive.google.com") return null;

  const pathId = parsed.pathname.match(/\/file\/d\/([^/]+)/)?.[1];
  if (pathId && GOOGLE_DRIVE_FILE_ID.test(pathId)) return pathId;

  const queryId = parsed.searchParams.get("id");
  if (queryId && GOOGLE_DRIVE_FILE_ID.test(queryId)) return queryId;

  return null;
}

export function googleDrivePreviewEmbedUrl(fileId: string): string {
  return `https://drive.google.com/file/d/${encodeURIComponent(fileId)}/preview`;
}

export function isAllowedFinalistVideoEmbedUrl(embedUrl: string): boolean {
  try {
    const parsed = new URL(embedUrl);
    if (parsed.protocol !== "https:") return false;
    const origin = `${parsed.protocol}//${parsed.hostname}`;
    return FINALIST_VIDEO_EMBED_ORIGINS.has(origin);
  } catch {
    return false;
  }
}

export function resolveVideoEmbed(url: string | null | undefined): VideoEmbed | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (!parsed.protocol.startsWith("https")) return null;
    const host = parsed.hostname.replace(/^www\./, "");
    if (host === "youtube.com" || host === "m.youtube.com") {
      const id = parsed.searchParams.get("v");
      if (!id) return null;
      const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
      if (!isAllowedFinalistVideoEmbedUrl(embedUrl)) return null;
      return {
        provider: "youtube",
        embedUrl,
        watchUrl: url,
      };
    }
    if (host === "youtu.be") {
      const id = parsed.pathname.replace(/^\//, "").split("/")[0];
      if (!id) return null;
      const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(id)}`;
      if (!isAllowedFinalistVideoEmbedUrl(embedUrl)) return null;
      return {
        provider: "youtube",
        embedUrl,
        watchUrl: url,
      };
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const segments = parsed.pathname.replace(/^\//, "").split("/").filter(Boolean);
      const id = host === "player.vimeo.com" ? segments[1] : segments[0];
      if (!id || !/^\d+$/.test(id)) return null;
      const embedUrl = `https://player.vimeo.com/video/${id}`;
      if (!isAllowedFinalistVideoEmbedUrl(embedUrl)) return null;
      return {
        provider: "vimeo",
        embedUrl,
        watchUrl: url,
      };
    }
    const driveId = extractGoogleDriveFileId(parsed);
    if (driveId) {
      const embedUrl = googleDrivePreviewEmbedUrl(driveId);
      if (!isAllowedFinalistVideoEmbedUrl(embedUrl)) return null;
      return {
        provider: "google-drive",
        embedUrl,
        watchUrl: url,
      };
    }
    return null;
  } catch {
    return null;
  }
}

/** Public page: embed when supported, otherwise link-only fallback (same watch URL). */
export function resolveFinalistProductVideo(url: string | null | undefined): {
  watchUrl: string;
  embed: VideoEmbed | null;
} | null {
  if (!url?.trim()) return null;
  const trimmed = url.trim();
  const embed = resolveVideoEmbed(trimmed);
  if (embed) return { watchUrl: embed.watchUrl, embed };
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:") return { watchUrl: trimmed, embed: null };
  } catch {
    return null;
  }
  return null;
}

export const FINALIST_PUBLIC_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
export const FINALIST_PUBLIC_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
