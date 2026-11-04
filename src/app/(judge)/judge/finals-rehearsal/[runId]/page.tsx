import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAnyRole } from "@/lib/auth/guards";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { prisma } from "@/lib/db/prisma";

export default async function JudgeRehearsalPage({ params }: { params: Promise<{ runId: string }> }) {
  const user = await requireAnyRole(["JUDGE", "ADMIN", "SUPER_ADMIN", "TECH_OPERATOR"]);
  const { runId } = await params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) notFound();

  const sessions = await prisma.match.findMany({
    where: { competitionId: run.competitionId, format: "GROUP_RANKING" },
    orderBy: { code: "asc" },
    select: { id: true, code: true, status: true, round: { select: { displayName: true } } },
  });

  return (
    <div className="space-y-4">
      <h1 className="display text-2xl">Chấm rehearsal</h1>
      <p className="text-sm text-slate-600">Competition rehearsal — không ảnh hưởng production.</p>
      <p className="text-sm">
        <Link href={`/judge/finals-rehearsal/${runId}/man-hinh`} className="font-medium text-blue-700 underline">
          Màn hình theo dõi rehearsal (chỉ xem)
        </Link>
      </p>
      <ul className="space-y-2">
        {sessions.map((session) => (
          <li key={session.id}>
            <Link href={`/judge/matches/${session.id}`} className="font-medium underline">
              {session.code} — {session.round.displayName}
            </Link>
            <span className="ml-2 text-xs text-slate-500">{session.status}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
