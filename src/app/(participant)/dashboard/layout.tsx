import { CompetitionCountdownBar } from "@/components/competition/competition-countdown-bar";
import { requireUser } from "@/lib/auth/guards";
import { DashboardNav } from "@/components/dashboard/nav";
import { getParticipantCompetitionCountdown } from "@/server/services/competition-countdown-service";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Dashboard thí sinh",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const countdown = await getParticipantCompetitionCountdown(user.id);
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
      <DashboardNav email={user.email} roles={user.roles} />
      <div className="flex min-w-0 flex-1 flex-col">
        {countdown ? <CompetitionCountdownBar {...countdown} /> : null}
        <div className="flex-1 p-6">{children}</div>
      </div>
    </div>
  );
}
