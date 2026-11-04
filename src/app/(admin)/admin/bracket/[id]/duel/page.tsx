import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAnyRole } from "@/lib/auth/guards";
import { DuelOperatorPanel } from "@/components/live/duel/duel-operator-panel";
import { canEnableDuel } from "@/server/domain/live-duel";
import type { Role } from "@/server/domain/permissions";
import { getDuelContext } from "@/server/services/live-duel-service";

export const dynamic = "force-dynamic";

export default async function AdminDuelPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireAnyRole(["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"]);
  const { id } = await params;
  const context = await getDuelContext(id);
  if (!context) notFound();
  const stageHref =
    context.isRehearsal && context.rehearsalRunId ? `/stage/rehearsal/${context.rehearsalRunId}/duel` : "/stage/duel";

  return (
    <div className="space-y-4">
      <p className="text-sm">
        <Link href={`/admin/bracket/${id}`} className="underline">
          ← Phiên {context.matchCode}
        </Link>
        {" · "}
        <Link href={`/admin/bracket/${id}/man-hinh`} className="underline">
          Màn hình trực tiếp
        </Link>
      </p>
      <h1 className="display text-3xl">Live Duel · Top 2</h1>
      <DuelOperatorPanel
        matchId={id}
        initialContext={context}
        stageHref={stageHref}
        canEnable={canEnableDuel(user.roles as Role[], context.isRehearsal)}
      />
    </div>
  );
}
