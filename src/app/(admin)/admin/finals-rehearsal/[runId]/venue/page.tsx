import Link from "next/link";
import { requireAnyRole } from "@/lib/auth/guards";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { resolveCurrentGroupRankingMatchId } from "@/server/services/finals-navigation-service";
import { notFound } from "next/navigation";
import { RehearsalVenueScreen } from "@/components/live/rehearsal-venue-screen";

export default async function RehearsalVenuePage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const { runId } = await params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) notFound();
  const sessionNav = await resolveCurrentGroupRankingMatchId(run.competitionId);

  return (
    <main className="min-h-screen bg-slate-100 p-2 md:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-amber-500 bg-amber-400 px-4 py-2 text-amber-950 shadow">
        <p className="text-sm font-bold uppercase tracking-wide">
          REHEARSAL — Venue LED · {run.label}
          {sessionNav.matchCode ? ` · ${sessionNav.matchCode}` : ""}
        </p>
        <Link href={`/admin/finals-rehearsal/${runId}`} className="text-sm font-medium underline">
          ← Control Room
        </Link>
      </div>
      <RehearsalVenueScreen runId={runId} />
    </main>
  );
}
