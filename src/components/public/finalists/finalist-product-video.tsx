import { ExternalLink, Play } from "lucide-react";
import { isAllowedFinalistVideoEmbedUrl } from "@/server/domain/finalist-public-profile";
import type { VideoEmbed } from "@/server/domain/finalist-public-profile";

export function FinalistProductVideo({
  watchUrl,
  embed,
}: {
  watchUrl: string;
  embed: VideoEmbed | null;
}) {
  const safeEmbed =
    embed && isAllowedFinalistVideoEmbedUrl(embed.embedUrl) ? embed.embedUrl : null;

  return (
    <div>
      <h2 className="display text-lg font-bold text-[#062f73]">Video giới thiệu</h2>
      {safeEmbed ? (
        <div className="mt-4 aspect-video overflow-hidden rounded-2xl border border-slate-200 bg-black shadow-lg">
          <iframe
            src={safeEmbed}
            title="Video giới thiệu sản phẩm"
            className="h-full w-full"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : null}
      <a
        href={watchUrl}
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-2 text-sm font-semibold text-[#1a73e8] hover:underline ${safeEmbed ? "mt-3" : "mt-4"}`}
      >
        {safeEmbed ? (
          <>
            <Play className="h-4 w-4" aria-hidden />
            Mở video trên nền tảng gốc
          </>
        ) : (
          <>
            <ExternalLink className="h-4 w-4" aria-hidden />
            Xem video
          </>
        )}
      </a>
      {embed?.provider === "google-drive" ? (
        <p className="mt-2 text-xs text-slate-500">
          Nếu khung video trống, kiểm tra quyền xem file trên Google Drive (chia sẻ &quot;Bất kỳ ai có liên kết&quot;).
        </p>
      ) : null}
    </div>
  );
}
