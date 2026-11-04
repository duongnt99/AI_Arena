import type { PublicFinalistProfileDetail } from "@/server/services/finalist-public-profile-service";

export function FinalistProfileHero({ profile }: { profile: PublicFinalistProfileDetail }) {
  const seedLabel = profile.seed != null ? `Seed ${profile.seed}` : null;
  const hasImage = Boolean(profile.teamImageUrl);

  return (
    <div className="overflow-hidden">
      {hasImage ? (
        <div className="w-full bg-gradient-to-br from-[#e8f0fe]/80 via-[#fcf9f8] to-[#fef7e0]/80">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={profile.teamImageUrl!}
            alt=""
            className="block w-full h-auto max-h-[min(85vh,40rem)]"
            decoding="async"
            fetchPriority="high"
          />
        </div>
      ) : (
        <div
          className="h-28 w-full bg-gradient-to-br from-[#e8f0fe] via-white to-[#fef7e0] md:h-36"
          aria-hidden
        />
      )}

      <div
        className="border-t border-white/30 bg-gradient-to-br from-[#062f73] via-[#0a4a9c] to-[#1a73e8]/90 px-6 py-8 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] md:px-10 md:py-9"
      >
        {seedLabel ? (
          <p className="display text-xs font-bold uppercase tracking-[0.25em] text-[#f4b400]">{seedLabel}</p>
        ) : null}
        <h1 className="display mt-2 text-[clamp(1.75rem,4.5vw,3rem)] font-extrabold leading-tight">
          {profile.displayName}
        </h1>
        <p className="mt-2 text-base text-white/90 md:text-lg">{profile.institutionDisplay}</p>
      </div>
    </div>
  );
}
