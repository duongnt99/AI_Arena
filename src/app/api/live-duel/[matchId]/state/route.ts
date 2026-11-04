import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import type { Role } from "@/server/domain/permissions";
import { canControlDuelProgram } from "@/server/domain/live-duel";
import { getDuelContext } from "@/server/services/live-duel-service";

export const dynamic = "force-dynamic";

/** Operator + Stage state (staff only). Production and rehearsal are separated by the real match id. */
export async function GET(_request: Request, context: { params: Promise<{ matchId: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  if (!canControlDuelProgram(session.user.roles as Role[])) {
    return NextResponse.json({ error: "Không có quyền." }, { status: 403 });
  }
  const { matchId } = await context.params;
  const duel = await getDuelContext(matchId);
  if (!duel) return NextResponse.json({ error: "Không tìm thấy phiên." }, { status: 404 });
  return NextResponse.json(duel, { headers: { "Cache-Control": "private, no-store" } });
}
