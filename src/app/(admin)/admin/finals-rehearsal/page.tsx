import Link from "next/link";
import { requireAnyRole } from "@/lib/auth/guards";
import { listActiveRehearsalRuns } from "@/server/services/finals-rehearsal-service";
import { CreateRehearsalRunButton } from "@/components/admin/finals-rehearsal/rehearsal-run-panel";

export default async function FinalsRehearsalIndexPage() {
  await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const runs = await listActiveRehearsalRuns();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="display text-3xl">Finals Rehearsal</h1>
        <p className="mt-2 text-sm text-slate-600">
          Chạy Chung kết thật (WebRTC, BGK, timer) trên Competition tách biệt — không ảnh hưởng production.
        </p>
      </div>
      <CreateRehearsalRunButton />
      <section className="space-y-2">
        <h2 className="font-semibold">Runs đang active</h2>
        {runs.length === 0 ? (
          <p className="text-sm text-slate-600">Chưa có rehearsal run.</p>
        ) : (
          <ul className="space-y-2">
            {runs.map((run) => (
              <li key={run.id}>
                <Link href={`/admin/finals-rehearsal/${run.id}`} className="font-medium underline">
                  {run.label}
                </Link>
                <span className="ml-2 text-xs text-slate-500">{run.createdAt.toISOString()}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
