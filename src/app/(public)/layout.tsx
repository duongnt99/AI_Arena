import { PublicFooter, PublicHeader } from "@/components/public/site-chrome";
import { auth } from "@/lib/auth";
import { formatPublicBrandName } from "@/lib/brand";
import { hasWorkspaceAccess, homePathForRoles } from "@/server/domain/permissions";
import { CompetitionCountdownBar } from "@/components/competition/competition-countdown-bar";
import { getPublicCompetitionCountdown } from "@/server/services/competition-countdown-service";
import { getProductionCompetition } from "@/server/services/competition-service";

export const dynamic = "force-dynamic";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const [session, competition, countdown] = await Promise.all([
    auth(),
    getProductionCompetition(),
    getPublicCompetitionCountdown(),
  ]);
  const brandName = competition
    ? formatPublicBrandName(competition.settings)
    : "AI Arena: Viet Nam 2026";
  const contactEmail = competition?.settings.officialContactEmail;
  return (
    <div className="flex min-h-screen flex-col">
      <PublicHeader
        workspaceHref={session?.user && hasWorkspaceAccess(session.user.roles) ? homePathForRoles(session.user.roles) : null}
        isAuthenticated={Boolean(session?.user)}
        brandName={brandName}
      />
      <div className="flex flex-1 flex-col pt-[68px]">
        {countdown ? <CompetitionCountdownBar {...countdown} /> : null}
        <main className="relative z-0 flex-1">{children}</main>
      </div>
      <PublicFooter
        brandName={brandName}
        contactEmail={contactEmail}
        isAuthenticated={Boolean(session?.user)}
      />
    </div>
  );
}
