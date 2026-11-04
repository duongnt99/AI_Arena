import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/guards";
import type { Role } from "@/server/domain/permissions";
import { userBelongsToRehearsalRun } from "@/lib/rehearsal/access";
import { PublicFinalsArenaView } from "@/components/live/public/public-finals-arena-view";
import {
  assertPublicArenaPayloadSafe,
  getRehearsalFinalsArenaPayload,
} from "@/server/services/public-finals-arena-service";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";

export default async function RehearsalLiveArenaPage({
  params,
}: {
  params: Promise<{ runId: string }>;
}) {
  const user = await requireUser();
  const { runId } = await params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) notFound();
  const roles = user.roles as Role[];
  const staff = roles.some((role) => ["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR", "JUDGE"].includes(role));
  const member = await userBelongsToRehearsalRun(user.id, run.competitionId);
  if (!staff && !member) notFound();

  const initialData = await getRehearsalFinalsArenaPayload(run.competitionId);
  assertPublicArenaPayloadSafe(initialData);

  return (
    <div className="space-y-4">
      <p className="text-sm">
        <Link href={`/admin/finals-rehearsal/${runId}`} className="underline">← Rehearsal control</Link>
        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">
          REHEARSAL — không public
        </span>
      </p>
      <h1 className="display text-3xl">Live Arena (rehearsal)</h1>
      <PublicFinalsArenaView
        initialData={initialData}
        pollUrl={`/api/rehearsal/${runId}/finals-arena`}
        detailHref={null}
      />
    </div>
  );
}
