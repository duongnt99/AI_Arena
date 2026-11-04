import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getActiveRehearsalRun } from "@/server/services/finals-rehearsal-service";
import { getMatchLiveScreenContextForCompetition } from "@/server/services/live-screen-service";
import { userBelongsToRehearsalRun } from "@/lib/rehearsal/access";
import type { Role } from "@/server/domain/permissions";

export async function GET(
  _request: Request,
  context: { params: Promise<{ runId: string }> },
) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const { runId } = await context.params;
  const run = await getActiveRehearsalRun(runId);
  if (!run) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const roles = session.user.roles as Role[];
  const staff = roles.some((r) => ["SUPER_ADMIN", "ADMIN", "TECH_OPERATOR"].includes(r));
  const member = await userBelongsToRehearsalRun(session.user.id, run.competitionId);
  if (!staff && !member) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const payload = await getMatchLiveScreenContextForCompetition(run.competitionId);
  return NextResponse.json(payload);
}
