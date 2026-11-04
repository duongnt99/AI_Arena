import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import type { Role } from "@/server/domain/permissions";
import { validateMonitorViewerAccess } from "@/server/services/live-screen-service";
import { readLiveScreenPresentationFocus } from "@/server/live-screen/presentation-focus";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ contestSessionId: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  const { contestSessionId } = await context.params;
  try {
    await validateMonitorViewerAccess({ userId: session.user.id, roles: session.user.roles as Role[], contestSessionId });
  } catch {
    return NextResponse.json({ error: "Không có quyền theo dõi màn hình." }, { status: 403 });
  }
  const focus = await readLiveScreenPresentationFocus(contestSessionId);
  return NextResponse.json(focus, { status: focus ? 200 : 404, headers: { "Cache-Control": "private, no-store" } });
}
