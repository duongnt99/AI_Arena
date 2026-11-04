import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getParticipantDuelState } from "@/server/services/live-duel-service";

export const dynamic = "force-dynamic";

/** Candidate-facing: only reveals whether duel is active for the caller's own team in this match. */
export async function GET(_request: Request, context: { params: Promise<{ matchId: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const { matchId } = await context.params;
  const state = await getParticipantDuelState({ userId: session.user.id, contestSessionId: matchId });
  return NextResponse.json(state, { headers: { "Cache-Control": "private, no-store" } });
}
