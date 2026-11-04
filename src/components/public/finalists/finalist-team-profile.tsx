import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { FinalistProfileHero } from "@/components/public/finalists/finalist-profile-hero";
import { FinalistProfileOrderedSections } from "@/components/public/finalists/finalist-profile-sections";
import { LandingBackground } from "@/components/public/landing/landing-background";
import type { PublicFinalistProfileDetail } from "@/server/services/finalist-public-profile-service";

export function FinalistTeamProfile({ profile }: { profile: PublicFinalistProfileDetail }) {
  return (
    <div className="landing-shell relative isolate min-h-screen overflow-hidden bg-[#fcf9f8]">
      <LandingBackground />
      <div className="landing-grid relative z-10 pb-20">
        <section className="mx-auto max-w-[960px] px-5 pt-10 md:px-8 md:pt-14">
          <Link
            href="/finalists"
            className="inline-flex items-center gap-2 text-sm font-semibold text-[#1a73e8] underline-offset-2 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            Quay về Top 8
          </Link>

          <div className="mt-8 overflow-hidden rounded-3xl border border-white/70 bg-white/90 shadow-[0_20px_60px_-24px_rgba(6,47,115,0.25)]">
            <FinalistProfileHero profile={profile} />

            <div className="space-y-10 px-6 py-10 md:px-12 md:py-12">
              <FinalistProfileOrderedSections profile={profile} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
